import json
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db import get_db, HealthProfile, PersonalizedPlan, User
from app.contexts.identity_access.service import (
    get_current_user,
    require_role,
    verify_partner_api_key,
)
from app.contexts.consultation_booking.service import ConsultationService
from app.contexts.personal_health_intelligence.partner_triage import (
    build_partner_activity_recommendations,
    evaluate_partner_injury_check,
)
from app.schemas.consultation import (
    ProfessionalDTO,
    SlotDTO,
    BookingRequest,
    BookingResponse,
    SharedAssessmentResponse,
)
from app.schemas.partner import (
    PartnerActivityRecommendationsResponse,
    PartnerBookingRequest,
    PartnerBookingResponse,
    PartnerInjuryCheckRequest,
    PartnerInjuryCheckResponse,
)
from app.schemas.common import PaginatedResponse

router = APIRouter(tags=["Consultation & Booking Context"])


# --- Public / Authenticated Endpoints for App Users ---

@router.get("/professionals", response_model=PaginatedResponse[ProfessionalDTO])
def list_professionals(
    specialty: Optional[str] = Query(None, pattern="^(doctor|dietitian)$"),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.get_professionals(specialty)
    return PaginatedResponse(items=items, total=len(items))


@router.get("/professionals/{id}/slots", response_model=PaginatedResponse[SlotDTO])
def get_slots(
    id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.get_professional_slots(id)
    return PaginatedResponse(items=items, total=len(items))


@router.post("/bookings", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def book_consultation(
    req: BookingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    return service.book_slot(current_user.id, req)


@router.get("/bookings", response_model=PaginatedResponse[BookingResponse])
def get_my_bookings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.list_my_bookings(current_user.id)
    return PaginatedResponse(items=items, total=len(items))


# --- Professional Role View (Consent Gated) ---

@router.get(
    "/professional/bookings/{id}/shared-assessment",
    response_model=SharedAssessmentResponse,
)
def get_shared_assessment(
    id: str,
    current_user: User = Depends(require_role("professional")),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    return service.get_shared_assessment_for_professional(current_user.id, id)


# --- Partner Endpoints (Scoped API Key) ---

@router.get("/partner/professionals", response_model=PaginatedResponse[ProfessionalDTO])
def partner_get_professionals(
    specialty: Optional[str] = Query(None, pattern="^(doctor|dietitian)$"),
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.get_professionals(specialty)
    return PaginatedResponse(items=items, total=len(items))


@router.get("/partner/professionals/{id}/slots", response_model=PaginatedResponse[SlotDTO])
def partner_get_slots(
    id: str,
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.get_professional_slots(id)
    return PaginatedResponse(items=items, total=len(items))


@router.post("/partner/bookings", response_model=PartnerBookingResponse, status_code=status.HTTP_201_CREATED)
def partner_create_booking(
    req: PartnerBookingRequest,
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    return service.book_from_partner(provider_id, req)


@router.get("/partner/bookings", response_model=PaginatedResponse[PartnerBookingResponse])
def partner_list_bookings(
    external_user_ref: Optional[str] = Query(None, max_length=128),
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    service = ConsultationService(db)
    items = service.list_partner_bookings(provider_id, external_user_ref=external_user_ref)
    return PaginatedResponse(items=items, total=len(items))


@router.get(
    "/partner/recommendations/physical-activity",
    response_model=PartnerActivityRecommendationsResponse,
)
def partner_get_physical_activity_recommendations(
    health_goal: Optional[str] = Query(
        None,
        pattern="^(general_wellbeing|balanced_nutrition|active_lifestyle|muscle_gain)$",
    ),
    activity_preference: Optional[str] = Query(None, max_length=200),
    has_injury: bool = Query(False),
    injury_area: Optional[str] = Query(None, max_length=100),
    include_general: bool = Query(True),
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    doctors = ConsultationService(db).get_professionals(specialty="doctor")
    return build_partner_activity_recommendations(
        health_goal=health_goal,
        activity_preference=activity_preference,
        has_injury=has_injury,
        injury_area=injury_area,
        include_general=include_general,
        doctors=doctors,
    )


@router.post("/partner/injury-check", response_model=PartnerInjuryCheckResponse)
def partner_check_injury_or_pain(
    req: PartnerInjuryCheckRequest,
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
):
    doctors = ConsultationService(db).get_professionals(specialty="doctor")
    return evaluate_partner_injury_check(req, doctors=doctors)


@router.get("/partner/nutrition-plan")
def partner_get_active_nutrition_plan(
    email: Optional[str] = Query(None, max_length=128),
    user_id: Optional[str] = Query(None, max_length=64),
    provider_id: str = Depends(verify_partner_api_key),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Partner-scoped nutrition plan summary authenticated via X-API-Key only
    (no end-user login required). Returns the active nutrition targets,
    safety_level, allergies, and recommended dietitians.
    """
    target_user = None
    if user_id:
        target_user = db.query(User).filter(User.id == user_id).first()
    elif email:
        target_user = db.query(User).filter(User.email == email.strip().lower()).first()
    else:
        target_user = db.query(User).filter(User.email == "pengguna.demo@ambatufit.local").first()

    plan_query = db.query(PersonalizedPlan)
    if target_user:
        plan_query = plan_query.filter(PersonalizedPlan.user_id == target_user.id)

    plan = (
        plan_query.filter(PersonalizedPlan.status == "active")
        .order_by(PersonalizedPlan.updated_at.desc(), PersonalizedPlan.version.desc())
        .first()
    ) or (
        plan_query.order_by(PersonalizedPlan.updated_at.desc(), PersonalizedPlan.version.desc()).first()
    )

    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Belum ada rencana nutrisi aktif untuk pengguna tersebut.",
        )

    profile = db.query(HealthProfile).filter(HealthProfile.user_id == plan.user_id).first()
    try:
        nutr = json.loads(plan.nutrition_section_json or "{}")
    except Exception:
        nutr = {}
    try:
        safety_notes = json.loads(plan.safety_notes_json or "[]")
    except Exception:
        safety_notes = []

    dietitians = ConsultationService(db).get_professionals(specialty="dietitian")
    return {
        "plan_id": plan.id,
        "user_ref": plan.user_id,
        "version": plan.version,
        "status": plan.status,
        "goal": plan.goal,
        "safety_level": plan.safety_level,
        "safety_notes": safety_notes,
        "targets": nutr.get("targets") or {},
        "guidance_notes": nutr.get("guidance_notes") or [],
        "allergies": profile.allergies if profile else [],
        "dietary_preferences": profile.dietary_preferences if profile else [],
        "recommended_professionals": [d.model_dump() for d in dietitians],
        "updated_at": plan.updated_at.isoformat() + "Z" if plan.updated_at else None,
    }

