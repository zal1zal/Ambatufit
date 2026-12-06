import pytest
from datetime import datetime, timedelta
from app.db import ProfessionalSlot, Booking


def test_b12_booking_collision_returns_409(client, db_session, demo_user_token):
    # Setup single slot
    now = datetime.utcnow()
    slot = ProfessionalSlot(
        id="slot-coll-01",
        professional_id="test-pro-01",
        starts_at=now + timedelta(days=2),
        ends_at=now + timedelta(days=2, hours=1),
        is_available=True,
    )
    db_session.add(slot)
    db_session.commit()

    # First booking -> Success 201
    res1 = client.post(
        "/api/v1/bookings",
        headers={"Authorization": f"Bearer {demo_user_token}"},
        json={
            "professional_id": "test-pro-01",
            "slot_id": "slot-coll-01",
        },
    )
    assert res1.status_code == 201

    # Second booking on the same slot -> Conflict 409
    res2 = client.post(
        "/api/v1/bookings",
        headers={"Authorization": f"Bearer {demo_user_token}"},
        json={
            "professional_id": "test-pro-01",
            "slot_id": "slot-coll-01",
        },
    )
    assert res2.status_code == 409
    assert res2.json()["error"]["code"] == "CONFLICT"


def test_calcom_external_slot_and_booking_preserves_internal_record(
    client, db_session, demo_user_token, monkeypatch
):
    from app.clients.integration_client import calcom_client
    from app.db import Professional

    if not db_session.get(Professional, "test-pro-01"):
        db_session.add(
            Professional(
                id="test-pro-01",
                display_name="dr. CalCom Uji",
                specialty="doctor",
                description="Dokter uji eksternal",
                is_active=True,
            )
        )
        db_session.commit()

    slot_start = (datetime.utcnow() + timedelta(days=3)).replace(microsecond=0)
    slot_end = slot_start + timedelta(hours=1)
    ext_slot_id = f"calcom:999:{slot_start.strftime('%Y%m%dT%H%M%SZ')}"

    monkeypatch.setattr(calcom_client, "is_configured", lambda: True)
    monkeypatch.setattr(
        calcom_client,
        "fetch_available_slots",
        lambda professional_id: [
            {
                "id": ext_slot_id,
                "professional_id": professional_id,
                "starts_at": slot_start,
                "ends_at": slot_end,
                "is_available": True,
            }
        ],
    )
    monkeypatch.setattr(
        calcom_client,
        "create_booking",
        lambda **kwargs: {"uid": "cal-uid-12345", "status": "confirmed"},
    )

    headers = {"Authorization": f"Bearer {demo_user_token}"}
    slots_res = client.get("/api/v1/professionals/test-pro-01/slots", headers=headers)
    assert slots_res.status_code == 200
    assert any(s["id"] == ext_slot_id for s in slots_res.json()["items"])

    book_res = client.post(
        "/api/v1/bookings",
        headers=headers,
        json={"professional_id": "test-pro-01", "slot_id": ext_slot_id},
    )
    assert book_res.status_code == 201
    body = book_res.json()
    assert body["external_provider"] == "calcom"
    assert body["external_booking_id"] == "cal-uid-12345"

    my_res = client.get("/api/v1/bookings", headers=headers)
    assert my_res.status_code == 200
    found = [b for b in my_res.json()["items"] if b["id"] == body["id"]]
    assert len(found) == 1
    assert found[0]["external_provider"] == "calcom"
    assert found[0]["external_booking_id"] == "cal-uid-12345"

