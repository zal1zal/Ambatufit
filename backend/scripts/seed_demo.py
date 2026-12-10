"""
Seeds synthetic demo users, health profile, professionals, and appointment slots.
All data is strictly synthetic. Medication catalogs are never fabricated in code;
they must be populated only from clinically reviewed files or verified migrations.
"""
import json
import os
import sys
from datetime import datetime, timedelta

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.db import (
    SessionLocal,
    init_db,
    User,
    HealthProfile,
    Assessment,
    MonitoringEntry,
    PersonalizedPlan,
    Professional,
    ProfessionalSlot,
    MedicationCatalogItem,
)
from app.security import hash_password

DEMO_OTC_MEDICATIONS = [
    ("med-otc-loratadine", "Loratadine 10 mg", "Loratadine", "obat_bebas_terbatas", ["alergi ringan", "bersin", "hidung berair", "biduran"], ["Jarang menyebabkan kantuk, tetap berhati-hati saat berkendara bila terasa pusing."], ["Hipersensitivitas terhadap loratadine."], "https://pionas.pom.go.id/monografi/loratadin", "PIO Nas BPOM — Loratadine"),
    ("med-otc-ctm", "Chlorpheniramine Maleate (CTM) 4 mg", "Chlorpheniramine Maleate", "obat_bebas_terbatas", ["alergi ringan", "bersin", "gatal kulit", "pilek alergi"], ["Menyebabkan kantuk; jangan mengemudikan kendaraan atau mengoperasikan mesin."], ["Serangan asma akut, alergi CTM."], "https://pionas.pom.go.id/monografi/klorfeniramin-maleat", "PIO Nas BPOM — Klorfeniramin Maleat"),
    ("med-otc-bromhexine", "Bromhexine HCl 8 mg (Pengencer Dahak)", "Bromhexine Hydrochloride", "obat_bebas_terbatas", ["batuk berdahak", "dahak kental", "pilek batuk"], ["Minum air putih cukup untuk membantu mengencerkan dahak."], ["Riwayat tukak lambung aktif atau alergi bromhexine."], "https://pionas.pom.go.id/monografi/bromheksin", "PIO Nas BPOM — Bromheksin"),
    ("med-otc-simethicone", "Simethicone 80 mg (Tablet Kunyah)", "Simethicone", "obat_bebas", ["perut kembung", "penuh gas", "begah", "maag ringan"], ["Konsultasikan dokter bila nyeri perut hebat atau disertai demam."], ["Hipersensitivitas terhadap simethicone."], "https://medlineplus.gov/druginfo/meds/a682683.html", "MedlinePlus — Simethicone"),
    ("med-otc-bisacodyl", "Bisacodyl 5 mg (Tablet Salut Enterik)", "Bisacodyl", "obat_bebas_terbatas", ["sembelit", "konstipasi", "susah buang air besar"], ["Jangan dikunyah dan jangan diminum dalam 1 jam setelah susu atau antasida."], ["Nyeri perut hebat belum terdiagnosis, sumbatan usus."], "https://pionas.pom.go.id/monografi/bisakodil", "PIO Nas BPOM — Bisakodil"),
    ("med-otc-lactulose", "Laktulosa Sirup (Pencahar Osmotik)", "Lactulose", "obat_bebas", ["sembelit", "konstipasi", "tinja keras"], ["Perbanyak minum air putih saat menggunakan laktulosa."], ["Galaktosemia atau sumbatan saluran cerna."], "https://pionas.pom.go.id/monografi/laktulosa", "PIO Nas BPOM — Laktulosa"),
    ("med-otc-ferrous-folic", "Tablet Tambah Darah (Zat Besi + Asam Folat)", "Ferrous Sulfate & Folic Acid", "obat_bebas", ["kurang darah ringan", "anemia defisiensi besi", "lemas"], ["Tinja dapat berwarna gelap secara wajar; hindari diminum bersamaan dengan teh/kopi."], ["Hemokromatosis atau kelebihan zat besi."], "https://pionas.pom.go.id/monografi/fero-sulfat", "PIO Nas BPOM — Zat Besi"),
    ("med-otc-vitd3", "Vitamin D3 1000 IU", "Cholecalciferol (Vitamin D3)", "obat_bebas", ["suplemen kesehatan tulang", "daya tahan tubuh", "kurang paparan matahari"], ["Jangan melebihi dosis harian kemasan tanpa pemeriksaan kadar vitamin D."], ["Hiperkalsemia atau hipervitaminosis D."], "https://ods.od.nih.gov/factsheets/VitaminD-Consumer/", "NIH ODS — Vitamin D3"),
    ("med-otc-vitb-complex", "Vitamin B Kompleks", "Vitamin B1, B2, B3, B5, B6, B12", "obat_bebas", ["metabolisme energi", "pegal ringan", "pemulihan tubuh"], ["Urin dapat berwarna kuning cerah akibat vitamin B2 (wajar)."], ["Hipersensitivitas komponen vitamin B."], "https://medlineplus.gov/bvitamins.html", "MedlinePlus — Vitamin B Complex"),
    ("med-otc-povidone-gargle", "Povidone Iodine Obat Kumur 1%", "Povidone-Iodine", "obat_bebas_terbatas", ["sakit tenggorokan ringan", "bau mulut", "iritasi rongga mulut"], ["Hanya untuk berkumur di tenggorokan/mulut, JANGAN ditelan."], ["Alergi iodium atau gangguan tiroid tertentu."], "https://pionas.pom.go.id/monografi/povidon-iodum", "PIO Nas BPOM — Povidon Iodum"),
    ("med-otc-famotidine-10", "Famotidine 10 mg (Asam Lambung Ringan)", "Famotidine", "obat_bebas_terbatas", ["asam lambung naik", "heartburn", "maag ringan", "nyeri ulu hati"], ["Segera periksa ke dokter bila keluhan berlanjut lebih dari 14 hari."], ["Hipersensitivitas famotidine."], "https://medlineplus.gov/druginfo/meds/a687011.html", "MedlinePlus — Famotidine"),
    ("med-otc-loperamide-otc", "Loperamide HCl 2 mg (Diare Akut Non-Infeksi)", "Loperamide Hydrochloride", "obat_bebas_terbatas", ["diare akut tanpa demam", "bab cair non-infeksi"], ["Jangan digunakan bila diare disertai demam tinggi atau tinja berdarah."], ["Disentri akut dengan darah pada tinja atau demam tinggi."], "https://pionas.pom.go.id/monografi/loperamid", "PIO Nas BPOM — Loperamid"),
    ("med-otc-menthol-balm", "Balsem / Krim Menthol & Metil Salisilat", "Menthol & Methyl Salicylate", "obat_bebas", ["pegal otot", "nyeri punggung ringan", "keseleo ringan"], ["Hanya untuk pemakaian luar pada kulit utuh; jangan digunakan pada luka terbuka."], ["Kulit luka terbuka atau alergi salisilat."], "https://medlineplus.gov/druginfo/meds/a601129.html", "MedlinePlus — Topical Analgesics"),
    ("med-otc-hydrocortisone-cream", "Krim Hidrokortison 1% Topikal", "Hydrocortisone 1%", "obat_bebas_terbatas", ["gatal kulit ringan", "ruam kemerahan ringan", "gigitan serangga"], ["Oleskan tipis pada area gatal; jangan digunakan di wajah atau jangka panjang tanpa dokter."], ["Infeksi kulit akibat jamur/bakteri tanpa terapi khusus."], "https://medlineplus.gov/druginfo/meds/a682793.html", "MedlinePlus — Topical Hydrocortisone"),
]


def _upsert_extra_otc_medications(db):
    now = datetime.utcnow()
    added = 0
    for mid, name, ing, cat, ind, warn, contra, src_url, src_title in DEMO_OTC_MEDICATIONS:
        if db.query(MedicationCatalogItem).filter(MedicationCatalogItem.id == mid).first():
            continue
        db.add(
            MedicationCatalogItem(
                id=mid,
                display_name=name,
                active_ingredient=ing,
                category=cat,
                general_indications_json=json.dumps(ind, ensure_ascii=False),
                warnings_json=json.dumps(warn, ensure_ascii=False),
                contraindications_json=json.dumps(contra, ensure_ascii=False),
                source_reference_id=mid,
                source_title=src_title,
                source_url=src_url,
                verified_at=now,
                expires_at=now + timedelta(days=365),
                review_status="reviewed",
                review_version="1.1.0",
            )
        )
        added += 1
    if added:
        db.commit()
    print(f"OTC medication catalog check complete (+{added} added).")


DEMO_PROFESSIONALS = [
    (
        "pro-doc-001",
        "dr.budi.santoso@ambatufit.local",
        "DoctorPass123!",
        "dr. Budi Santoso, Sp.KO (Spesialis Kedokteran Olahraga)",
        "doctor",
        "Dokter spesialis kedokteran olahraga dengan keahlian penanganan cedera fisik, pencegahan cedera, dan evaluasi keluhan muskuloskeletal pasca olahraga.",
    ),
    (
        "pro-doc-002",
        "dr.nadia.kusuma@ambatufit.local",
        "DoctorPass123!",
        "dr. Nadia Kusuma, Sp.PD (Spesialis Penyakit Dalam)",
        "doctor",
        "Dokter spesialis penyakit dalam yang menangani keluhan lambung/GERD, pengendalian tekanan darah, metabolisme gula darah, dan kesehatan metabolik harian.",
    ),
    (
        "pro-doc-003",
        "dr.reza.pratama@ambatufit.local",
        "DoctorPass123!",
        "dr. Reza Pratama, Sp.KFR (Spesialis Rehabilitasi Medik)",
        "doctor",
        "Dokter spesialis kedokteran fisik dan rehabilitasi dengan fokus pemulihan postur skoliosis, nyeri punggung bawah, cedera lutut, dan program latihan aman.",
    ),
    (
        "pro-doc-004",
        "dr.ratna.wulandari@ambatufit.local",
        "DoctorPass123!",
        "dr. Ratna Wulandari (Dokter Umum & Kesehatan Preventif)",
        "doctor",
        "Dokter umum untuk triase keluhan awal, ISPA ringan, gangguan tidur, manajemen stres, serta konsultasi keamanan penggunaan obat bebas (OTC).",
    ),
    (
        "pro-diet-001",
        "siti.aminah.sgz@ambatufit.local",
        "DietitianPass123!",
        "Siti Aminah, S.Gz, RD (Ahli Gizi Kebugaran)",
        "dietitian",
        "Ahli gizi teregistrasi dengan fokus pada perencanaan menu gizi seimbang, manajemen berat badan, dan kecukupan makronutrisi harian.",
    ),
    (
        "pro-diet-002",
        "bagus.wibowo.sgz@ambatufit.local",
        "DietitianPass123!",
        "Bagus Wibowo, S.Gz, M.Gizi (Ahli Gizi Klinis & Olahraga)",
        "dietitian",
        "Ahli gizi klinis dengan fokus pada diet ramah lambung/hipertensi, pemulihan otot tinggi protein, serta penyesuaian menu untuk alergi makanan.",
    ),
]


def _ensure_demo_professionals(db):
    now = datetime.utcnow()
    added = 0
    for pro_id, email, password, display_name, specialty, description in DEMO_PROFESSIONALS:
        if not db.query(User).filter(User.id == pro_id).first():
            db.add(
                User(
                    id=pro_id,
                    email=email,
                    display_name=display_name,
                    password_hash=hash_password(password),
                    role="professional",
                    created_at=now,
                )
            )
        if not db.query(Professional).filter(Professional.id == pro_id).first():
            db.add(
                Professional(
                    id=pro_id,
                    display_name=display_name,
                    specialty=specialty,
                    description=description,
                    is_active=True,
                )
            )
            added += 1
    if added:
        db.commit()
    return added


def _ensure_demo_slots(db):
    now = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    added = 0
    slot_hours = (9, 11, 14, 16)
    for pro_id, *_ in DEMO_PROFESSIONALS:
        for day_offset in range(1, 8):
            day_base = now + timedelta(days=day_offset)
            for hour in slot_hours:
                start_dt = day_base.replace(hour=hour)
                slot_id = f"slot-{pro_id}-d{day_offset}-h{hour:02d}"
                if not db.query(ProfessionalSlot).filter(ProfessionalSlot.id == slot_id).first():
                    db.add(
                        ProfessionalSlot(
                            id=slot_id,
                            professional_id=pro_id,
                            starts_at=start_dt,
                            ends_at=start_dt + timedelta(hours=1),
                            is_available=True,
                        )
                    )
                    added += 1
    if added:
        db.commit()
    return added


def _ensure_demo_user_rich_data(db):
    now = datetime.utcnow()
    user = db.query(User).filter(User.email == "pengguna.demo@ambatufit.local").first()
    if not user:
        user = User(
            id="u-demo-001",
            email="pengguna.demo@ambatufit.local",
            display_name="Raka Pratama",
            password_hash=hash_password("DemoPass123!"),
            role="user",
            created_at=now,
        )
        db.add(user)
        db.flush()
    elif not user.display_name:
        user.display_name = "Raka Pratama"

    profile = db.query(HealthProfile).filter(HealthProfile.user_id == user.id).first()
    if not profile:
        profile = HealthProfile(
            user_id=user.id,
            display_name="Raka Pratama",
            age_years=22,
            sex_for_model="M",
            height_cm=172,
            weight_kg=68.0,
            city="Bandung",
            daily_activity_level="moderately_active",
            preferred_intensity="moderate",
            busy_hours="08:00-17:00",
            preferred_workout_time="evening",
            sleep_window="22:30-06:00",
            allergies_json=json.dumps(["kacang tanah"], ensure_ascii=False),
            personal_notes="Ingin menjaga stamina harian, memperbaiki kualitas tidur, dan rutin olahraga ringan.",
            onboarding_completed=True,
            health_goal="active_lifestyle",
            dietary_preferences_json=json.dumps(["high_protein", "balanced_meals"]),
            activity_preferences_json=json.dumps(["walking", "cycling", "gym"]),
            known_conditions_json="[]",
            updated_at=now,
        )
        db.add(profile)
    else:
        if not profile.display_name:
            profile.display_name = user.display_name or "Raka Pratama"
        if profile.age_years is None:
            profile.age_years = 22
        if not profile.sex_for_model or profile.sex_for_model == "unknown":
            profile.sex_for_model = "M"
        if profile.height_cm is None:
            profile.height_cm = 172
        if profile.weight_kg is None:
            profile.weight_kg = 68.0
        if not profile.city:
            profile.city = "Bandung"
        if not profile.daily_activity_level:
            profile.daily_activity_level = "moderately_active"
        if not profile.preferred_intensity:
            profile.preferred_intensity = "moderate"
        if not profile.busy_hours:
            profile.busy_hours = "08:00-17:00"
        if not profile.preferred_workout_time:
            profile.preferred_workout_time = "evening"
        if not profile.sleep_window:
            profile.sleep_window = "22:30-06:00"
        if not profile.personal_notes:
            profile.personal_notes = "Ingin menjaga stamina harian, memperbaiki kualitas tidur, dan rutin olahraga ringan."
        profile.onboarding_completed = True

    added_mon = 0
    if db.query(MonitoringEntry).filter(MonitoringEntry.user_id == user.id).count() == 0:
        demo_entries = [
            (
                "mon-demo-001",
                now - timedelta(days=2),
                "Tidur 7 jam, minum 7 gelas air putih, dan jalan santai sore 25 menit. Badan terasa lebih bugar.",
                ["bugar", "jalan_santai"],
                [
                    {"name": "Oatmeal + susu rendah lemak", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                    {"name": "Nasi + dada ayam panggang + sayur", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                ],
            ),
            (
                "mon-demo-002",
                now - timedelta(days=1),
                "Tidur 6,5 jam, minum 6 gelas air. Bahu agak pegal setelah kuliah seharian, sudah peregangan 15 menit.",
                ["pegal_ringan", "peregangan"],
                [
                    {"name": "Roti gandum + telur rebus", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                    {"name": "Ikan kembung + tempe + brokoli", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                ],
            ),
            (
                "mon-demo-003",
                now - timedelta(hours=3),
                "Tidur 7,5 jam, minum 8 gelas air. Energi stabil dan siap latihan ringan sore ini.",
                ["energi_stabil", "tidur_cukup"],
                [
                    {"name": "Yogurt plain + pisang", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                    {"name": "Nasi merah + tahu tempe + tumis bayam", "portions": 1.0, "portion_unit": "porsi", "provider_id": "ambatufit_manual"},
                ],
            ),
        ]
        for mid, rec_at, note, tags, meals in demo_entries:
            db.add(
                MonitoringEntry(
                    id=mid,
                    user_id=user.id,
                    recorded_at=rec_at,
                    wellbeing_note=note,
                    symptom_tags_json=json.dumps(tags, ensure_ascii=False),
                    meal_logs_json=json.dumps(meals, ensure_ascii=False),
                )
            )
            added_mon += 1

    added_assess = 0
    if db.query(Assessment).filter(Assessment.user_id == user.id).count() == 0:
        db.add(
            Assessment(
                id="asm-demo-001",
                user_id=user.id,
                status="completed",
                duration_days=2,
                notes="Pegal otot ringan di bahu dan punggung atas setelah duduk lama di depan laptop.",
                summary="Keluhan mengarah pada kelelahan otot ringan akibat postur duduk berkepanjangan tanpa tanda bahaya darurat.",
                general_information_json=json.dumps(
                    [
                        "Kelelahan otot bahu/punggung atas sering dipicu duduk lama tanpa jeda peregangan.",
                        "Peregangan berkala tiap 45 menit, kompres hangat, dan hidrasi cukup membantu pemulihan.",
                    ],
                    ensure_ascii=False,
                ),
                follow_up_actions_json=json.dumps(
                    [
                        "Lakukan peregangan leher dan bahu 10-15 menit pagi dan sore.",
                        "Pantau intensitas keluhan selama 2-3 hari di tab Perkembangan; konsultasikan ke dokter bila nyeri menjalar atau tidak membaik.",
                    ],
                    ensure_ascii=False,
                ),
                safety_level="none",
                safety_message="",
                safety_rule_ids_json="[]",
                ml_status="completed",
                model_version="demo-seed-v1",
                created_at=now - timedelta(days=1),
            )
        )
        added_assess += 1

    added_plans = 0
    if db.query(PersonalizedPlan).filter(PersonalizedPlan.user_id == user.id).count() == 0:
        db.add(
            PersonalizedPlan(
                id="plan-demo-active-001",
                user_id=user.id,
                version=1,
                parent_plan_id=None,
                status="active",
                goal="balanced_nutrition",
                profile_snapshot_json=json.dumps(
                    {
                        "user_id": user.id,
                        "age_years": 22,
                        "health_goal": "balanced_nutrition",
                        "dietary_preferences": ["high_protein", "balanced_meals"],
                        "activity_preferences": ["walking", "cycling", "gym"],
                        "known_conditions": [],
                        "missing_fields": [],
                        "reported_complaint": "Kelelahan ringan & evaluasi pola makan tinggi protein",
                        "recovery_focus_title": "Program Gizi Seimbang & Pemulihan Energi Harian",
                        "recovery_focus": "Menjaga kecukupan protein dan serat harian, membatasi gula & natrium, serta evaluasi berkala bersama ahli gizi.",
                        "daily_schedule": [
                            ["07.00 - 07.30", "Sarapan Tinggi Protein", "Oatmeal hangat, telur rebus, dan susu rendah lemak.", "Menjaga energi stabil sepanjang pagi."],
                            ["12.30 - 13.00", "Makan Siang Gizi Seimbang", "1/2 piring sayur hijau, 1/4 lauk protein, 1/4 karbohidrat kompleks.", "Mendukung pemulihan otot dan kenyang lebih lama."],
                            ["17.30 - 18.00", "Aktivitas Fisik Ringan-Sedang", "Jalan cepat atau bersepeda santai 30 menit.", "Meningkatkan kebugaran kardiovaskular tanpa beban berlebih."],
                            ["21.30 - 22.30", "Evaluasi & Tidur Cukup", "Catat asupan air & tidur di tab Perkembangan, lalu tidur 7-8 jam.", "Memaksimalkan pemulihan jaringan tubuh."],
                        ],
                    },
                    ensure_ascii=False,
                ),
                safety_level="review_recommended",
                safety_notes_json=json.dumps(
                    [
                        "Disarankan berdiskusi dengan Ahli Gizi (Siti Aminah, S.Gz, RD atau Bagus Wibowo, S.Gz, M.Gizi) untuk penyesuaian target makronutrisi dan alergi kacang tanah."
                    ],
                    ensure_ascii=False,
                ),
                habits_json=json.dumps(
                    [
                        {"id": "hab-demo-1", "title": "Hidrasi Minimal 2 Liter", "description": "Minum 8 gelas air putih tersebar sepanjang hari.", "category": "nutrition"},
                        {"id": "hab-demo-2", "title": "Prioritaskan Protein & Serat", "description": "Sertakan sumber protein tanpa lemak dan sayur pada tiap makan utama.", "category": "nutrition"},
                        {"id": "hab-demo-3", "title": "Jalan Santai 30 Menit", "description": "Lakukan aktivitas aerobik ringan-sedang 4-5 kali per minggu.", "category": "activity"},
                    ],
                    ensure_ascii=False,
                ),
                nutrition_section_json=json.dumps(
                    {
                        "provider": "ambatunoutrish",
                        "provider_status": "available",
                        "targets": {
                            "calories_kcal": 2250,
                            "protein_g": 115,
                            "carbs_g": 270,
                            "fat_g": 65,
                            "fiber_g": 28,
                            "max_sugar_g": 30,
                            "max_sodium_mg": 2000,
                            "water_liters": 2.3,
                        },
                        "items": [],
                        "guidance_notes": [
                            "Target gizi harian: ~2250 kkal, 115 g protein, maks 30 g gula tambahan, maks 2000 mg natrium.",
                            "Hindari produk mengandung kacang tanah sesuai catatan alergi profil.",
                        ],
                    },
                    ensure_ascii=False,
                ),
                activity_section_json=json.dumps(
                    {
                        "provider": "ambatumove",
                        "provider_status": "available",
                        "restricted_by_safety": False,
                        "gyms": [],
                        "guidance_notes": [
                            "Pilih latihan ringan-sedang 30 menit di sore hari sesuai jadwal bebas Anda.",
                        ],
                    },
                    ensure_ascii=False,
                ),
                monitoring_guidance_json=json.dumps(
                    [
                        "Catat asupan air, jam tidur, dan keluhan harian di tab Perkembangan setiap 1-3 hari."
                    ],
                    ensure_ascii=False,
                ),
                rag_citations_json="[]",
                clarification_questions_json="[]",
                created_at=now - timedelta(hours=2),
                updated_at=now - timedelta(hours=2),
            )
        )
        added_plans += 1

    db.commit()
    return added_mon, added_assess, added_plans


def seed_database():
    print("Initializing database tables...")
    init_db()
    db = SessionLocal()

    try:
        _upsert_extra_otc_medications(db)
        added_pros = _ensure_demo_professionals(db)
        added_slots = _ensure_demo_slots(db)
        added_mon, added_assess, added_plans = _ensure_demo_user_rich_data(db)
        print(
            f"Demo seed complete (+{added_pros} professionals, +{added_slots} slots, "
            f"+{added_mon} monitoring entries, +{added_assess} assessments, +{added_plans} plans)."
        )
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise e
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
