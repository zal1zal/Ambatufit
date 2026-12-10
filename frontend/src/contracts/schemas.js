import { z } from 'zod';

export const assessmentStatuses = ['completed', 'safety_alert', 'model_unavailable'];
export const safetyLevels = ['none', 'review_recommended', 'urgent'];
export const evidenceSchema = z
  .object({
    evidence_code: z.string().min(1),
    label_id: z.string().optional(),
    question_id: z.string().optional(),
    value_type: z.enum(['boolean', 'categorical', 'multichoice']),
    options: z.array(z.object({ value: z.union([z.string(), z.number(), z.boolean()]), label_id: z.string() })).nullable().optional(),
  })
  .passthrough();
export const assessmentInputSchema = z.object({
  evidence_entries: z
    .array(
      z.object({
        evidence_code: z.string().min(1),
        value: z.union([
          z.boolean(),
          z.string(),
          z.number(),
          z.array(z.union([z.string(), z.number(), z.boolean()])),
        ]),
      }),
    )
    .min(1),
  duration_days: z.number().int().positive().optional(),
  notes: z.string().max(2000).optional(),
});
export const assessmentResultSchema = z
  .object({
    id: z.string().min(1),
    status: z.enum(assessmentStatuses),
    created_at: z.string().datetime({ offset: true }),
    summary: z.string(),
    general_information: z.array(z.string()),
    follow_up_actions: z.array(z.string()),
    safety: z.object({
      level: z.enum(safetyLevels),
      message: z.string(),
      rule_ids: z.array(z.string()),
    }),
    ml_assessment: z.object({
      status: z.enum(['completed', 'unavailable', 'skipped']),
      model_version: z.string().nullable(),
    }),
    disclaimer: z.string(),
  })
  .passthrough();
export const profileUpdateSchema = z
  .object({
    display_name: z.string().max(128).nullable().optional(),
    health_goal: z.enum([
      'general_wellbeing',
      'balanced_nutrition',
      'active_lifestyle',
      'muscle_gain',
    ]),
    age_years: z.number().int().min(0).max(130).nullable().optional(),
    sex_for_model: z.enum(['M', 'F', 'unknown']).optional(),
    height_cm: z.number().int().min(50).max(260).nullable().optional(),
    weight_kg: z.number().min(10).max(350).nullable().optional(),
    city: z.string().max(120).nullable().optional(),
    daily_activity_level: z.enum(['sedentary', 'lightly_active', 'moderately_active', 'very_active']).nullable().optional(),
    preferred_intensity: z.enum(['low', 'moderate', 'vigorous']).nullable().optional(),
    busy_hours: z.string().max(160).nullable().optional(),
    preferred_workout_time: z.enum(['morning', 'afternoon', 'evening', 'weekend_focus']).nullable().optional(),
    sleep_window: z.string().max(64).nullable().optional(),
    allergies: z.array(z.string()).optional(),
    personal_notes: z.string().max(1500).nullable().optional(),
    onboarding_completed: z.boolean().optional(),
  })
  .passthrough();
export const mealPortionLogItemSchema = z
  .object({
    food_id: z.string().max(64).nullable().optional(),
    name: z.string().min(1).max(160),
    portions: z.number().positive().max(20).default(1),
    portion_unit: z.string().max(40).default('porsi'),
    calories_kcal: z.number().nonnegative().nullable().optional(),
    protein_g: z.number().nonnegative().nullable().optional(),
    carbs_g: z.number().nonnegative().nullable().optional(),
    fat_g: z.number().nonnegative().nullable().optional(),
    provider_id: z.enum(['ambatunoutrish', 'ambatufit_manual']).default('ambatufit_manual'),
  })
  .passthrough();
export const monitoringInputSchema = z.object({
  recorded_at: z.string().datetime({ offset: true }),
  wellbeing_note: z.string().min(1).max(2000),
  symptom_tags: z.array(z.string()).default([]),
  meal_logs: z.array(mealPortionLogItemSchema).default([]),
});
export const bookingInputSchema = z.object({
  professional_id: z.string().min(1),
  slot_id: z.string().min(1),
});
export function isAssessmentResult(value) {
  return assessmentResultSchema.safeParse(value).success;
}
export function isEvidence(value) {
  return evidenceSchema.safeParse(value).success;
}

export const providerStatusSchema = z.enum(['available', 'unavailable', 'not_configured']);
export const listSchema = (item) => z.object({ items: z.array(item), total: z.number().int().nonnegative() }).passthrough();
export const userSchema = z.object({ id: z.string().min(1), email: z.string(), role: z.enum(['user', 'professional', 'partner']), display_name: z.string().nullable().optional() }).passthrough();
export const registerInputSchema = z.object({ email: z.string().min(3).max(128), password: z.string().min(6), display_name: z.string().max(128).nullable().optional() });
export const accountUpdateInputSchema = z.object({ display_name: z.string().max(128).nullable().optional() });
export const passwordChangeInputSchema = z.object({ current_password: z.string().min(6), new_password: z.string().min(6) });
export const passwordChangeResponseSchema = z.object({ status: z.string(), message: z.string() }).passthrough();
export const logoutResponseSchema = z.object({ status: z.string(), revoked: z.boolean(), message: z.string() }).passthrough();
export const loginSchema = z.object({ access_token: z.string().min(1), token_type: z.literal('bearer'), expires_in: z.number().positive(), user: userSchema });
export const profileSchema = profileUpdateSchema.extend({ user_id: z.string().min(1), display_name: z.string().nullable().optional(), age_years: z.number().int().min(0).max(130).nullable(), dietary_preferences: z.array(z.string()), activity_preferences: z.array(z.string()), known_conditions: z.array(z.string()), updated_at: z.string().datetime({ offset: true }) }).passthrough();
export const assessmentListItemSchema = z.object({ id: z.string(), status: z.enum(assessmentStatuses), created_at: z.string().datetime({ offset: true }), summary: z.string(), safety_level: z.enum(safetyLevels) });
export const guidanceItemSchema = z.object({ id: z.string(), category: z.string(), title: z.string(), description: z.string(), source: z.object({ provider_id: z.string(), reference_id: z.string() }), readiness: z.enum(['ready', 'needs_review', 'unavailable']) });
export const guidanceSchema = z.object({ items: z.array(guidanceItemSchema), provider_status: z.object({ ambatunoutrish: providerStatusSchema, ambatumove: providerStatusSchema }) });
export const monitoringSchema = monitoringInputSchema.extend({ id: z.string(), user_id: z.string() });
export const medicationSourceSchema = z.object({
  reference_id: z.string().min(1),
  title: z.string().min(1),
  url: z.string().min(1),
  verified_at: z.string().datetime({ offset: true }),
});
export const medicationDetailSchema = z.object({
  id: z.string().min(1),
  display_name: z.string().min(1),
  active_ingredient: z.string().min(1),
  category: z.enum(['obat_bebas', 'obat_bebas_terbatas']),
  general_indications: z.array(z.string()),
  warnings: z.array(z.string()),
  contraindications: z.array(z.string()),
  source: medicationSourceSchema,
  disclaimer: z.string().min(1),
});
export const medicationInformationSchema = z.object({
  items: z.array(medicationDetailSchema),
  total: z.number().int().nonnegative(),
  information_status: z.enum(['available', 'restricted', 'unavailable']),
  message: z.string(),
});
export const professionalSchema = z.object({ id: z.string(), display_name: z.string(), specialty: z.enum(['doctor', 'dietitian']), description: z.string(), is_active: z.boolean() });
export const slotSchema = z.object({ id: z.string(), professional_id: z.string(), starts_at: z.string().datetime({ offset: true }), ends_at: z.string().datetime({ offset: true }), is_available: z.boolean() });
export const bookingSchema = bookingInputSchema.extend({ id: z.string(), status: z.string(), created_at: z.string().datetime({ offset: true }), consent_id: z.string().nullable().optional(), professional_name: z.string().nullable().optional(), starts_at: z.string().datetime({ offset: true }).nullable().optional(), ends_at: z.string().datetime({ offset: true }).nullable().optional(), external_provider: z.string().nullable().optional(), external_booking_id: z.string().nullable().optional() }).passthrough();
export const consentInputSchema = z.object({ assessment_id: z.string().min(1), professional_id: z.string().min(1), booking_id: z.string().min(1), grant: z.literal(true), expires_at: z.string().datetime({ offset: true }).optional() });
export const consentSchema = z.object({ id: z.string(), status: z.enum(['active', 'revoked', 'expired']) });
export const capabilitiesSchema = z.object({ ai_inference: providerStatusSchema, nutrition_integration: providerStatusSchema, gym_integration: providerStatusSchema });
export const sharedAssessmentSchema = z.object({ assessment_id: z.string(), user_id: z.string(), created_at: z.string().datetime({ offset: true }), summary: z.string(), safety_level: z.enum(safetyLevels), general_information: z.array(z.string()), disclaimer: z.string() });
const nutritionItemSchema = z.object({ id: z.string(), name: z.string(), calories_kcal: z.number().nonnegative().nullable(), protein_g: z.number().nonnegative().nullable(), carbs_g: z.number().nonnegative().nullable(), fat_g: z.number().nonnegative().nullable(), provider_id: z.literal('ambatunoutrish') });
const gymItemSchema = z.object({ id: z.string(), name: z.string(), address: z.string().nullable(), latitude: z.number().min(-90).max(90).nullable(), longitude: z.number().min(-180).max(180).nullable(), facilities: z.array(z.string()), opening_hours: z.string().nullable(), class_schedule: z.array(z.string()), provider_id: z.literal('ambatumove') });
export const nutritionSchema = listSchema(nutritionItemSchema).extend({ provider_status: providerStatusSchema });
export const gymsSchema = listSchema(gymItemSchema).extend({ provider_status: providerStatusSchema });
export const loginInputSchema = z.object({ email: z.string().min(3).max(128), password: z.string().min(6) });
export const evidenceListSchema = listSchema(evidenceSchema);
export const assessmentListSchema = listSchema(assessmentListItemSchema);
export const monitoringListSchema = listSchema(monitoringSchema);
export const professionalListSchema = listSchema(professionalSchema);
export const slotListSchema = listSchema(slotSchema);
export const bookingListSchema = listSchema(bookingSchema);

export const diseaseSummarySchema = z
  .object({
    id: z.string(),
    canonical_name: z.string(),
    indonesian_name: z.string().nullable().optional(),
    english_name: z.string().nullable().optional(),
    icd_code: z.string().nullable().optional(),
    short_description: z.string().nullable().optional(),
    matched_aliases: z.array(z.string()).default([]),
    relevance_score: z.number().default(0),
    source_references: z.array(z.any()).default([]),
  })
  .passthrough();
export const diseaseDetailSchema = diseaseSummarySchema
  .extend({
    synonyms: z.array(z.string()).default([]),
    lay_terms: z.array(z.string()).default([]),
    causes: z.string().nullable().optional(),
    symptoms: z.string().nullable().optional(),
    risk_factors: z.string().nullable().optional(),
    prevention_management: z.string().nullable().optional(),
    disclaimer: z.string().optional(),
  })
  .passthrough();
export const diseaseSearchSchema = listSchema(diseaseSummarySchema).extend({
  ambiguous: z.boolean().default(false),
  suggestions: z.array(z.string()).default([]),
  corrected_query: z.string().nullable().optional(),
});

export const medicationProductSchema = z
  .object({
    id: z.string(),
    product_name: z.string(),
    brand_name: z.string().nullable().optional(),
    generic_name: z.string().nullable().optional(),
    active_ingredients: z.array(z.string()).default([]),
    is_combination: z.boolean().default(false),
    strength: z.string().nullable().optional(),
    dosage_form: z.string().nullable().optional(),
    route: z.string().nullable().optional(),
    marketing_authorization_holder: z.string().nullable().optional(),
    registration_number: z.string().nullable().optional(),
    registration_status: z.string(),
    indications: z.string().nullable().optional(),
    contraindications: z.string().nullable().optional(),
    warnings: z.string().nullable().optional(),
    interactions: z.string().nullable().optional(),
    label_summary: z.string().nullable().optional(),
    source_id: z.string(),
    source_url: z.string(),
    updated_at: z.string(),
    matched_fields: z.array(z.string()).default([]),
    relevance_score: z.number().default(0),
  })
  .passthrough();
export const medicationProductSearchSchema = listSchema(medicationProductSchema).extend({
  corrected_query: z.string().nullable().optional(),
});

export const knowledgeSourceSchema = z
  .object({
    source_id: z.string().optional(),
    id: z.string().optional(),
    title: z.string().optional(),
    url: z.string().optional(),
    verification_status: z.string().optional(),
  })
  .passthrough();

export const chatCitationSchema = z
  .object({
    source_id: z.string(),
    title: z.string(),
    url: z.string().default(''),
    snippet: z.string().default(''),
    verification_status: z.string().default('verified'),
  })
  .passthrough();
export const conversationSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    active_topic: z.string().nullable().optional(),
    summary: z.string().nullable().optional(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .passthrough();
export const chatMessageSchema = z
  .object({
    id: z.string(),
    conversation_id: z.string(),
    role: z.enum(['user', 'assistant']),
    content: z.string(),
    intent: z.string().nullable().optional(),
    citations: z.array(chatCitationSchema).default([]),
    safety_alert: z.boolean().default(false),
    generation_mode: z.string().nullable().optional(),
    created_at: z.string().datetime({ offset: true }),
  })
  .passthrough();
export const chatTurnSchema = z
  .object({
    conversation: conversationSchema,
    user_message: chatMessageSchema,
    assistant_message: chatMessageSchema,
    evidence_sufficient: z.boolean().default(true),
    clarification_needed: z.boolean().default(false),
    suggested_entities: z.array(z.string()).default([]),
    llm_provider: z.string().default('none'),
    llm_model: z.string().nullable().optional(),
  })
  .passthrough();

export const personalizedPlanSchema = z
  .object({
    id: z.string(),
    version: z.number().int().positive(),
    parent_plan_id: z.string().nullable().optional(),
    status: z.enum(['draft', 'active', 'completed', 'needs_review', 'archived']),
    goal: z.string(),
    goal_summary: z.string(),
    personalization_basis: z.record(z.any()),
    habits: z.array(z.record(z.any())),
    nutrition: z.record(z.any()),
    activity: z.record(z.any()),
    safety_level: z.enum(safetyLevels),
    safety_notes: z.array(z.string()),
    rag_citations: z.array(chatCitationSchema),
    monitoring_guidance: z.array(z.string()),
    clarification_questions: z.array(z.string()),
    revision_reason: z.string().nullable().optional(),
    disclaimer: z.string(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .passthrough();
export const progressSummarySchema = z
  .object({
    monitoring_count: z.number().int().nonnegative(),
    assessments_count: z.number().int().nonnegative(),
    plans_count: z.number().int().nonnegative(),
    active_plan_id: z.string().nullable().optional(),
    active_plan_version: z.number().int().nullable().optional(),
    latest_safety_level: z.enum(safetyLevels),
    recent_assessments: z.array(z.any()),
    recent_monitoring: z.array(z.any()),
    plan_history: z.array(z.any()),
  })
  .passthrough();

export const ambatuMoveMetaSchema = z
  .object({
    request_id: z.string().nullable().optional(),
    pagination: z
      .object({
        limit: z.number().int().nonnegative().optional(),
        offset: z.number().int().nonnegative().optional(),
        total: z.number().int().nonnegative().optional(),
        has_more: z.boolean().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const ambatuMoveEnvelopeSchema = (dataSchema) =>
  z
    .object({
      data: dataSchema,
      meta: ambatuMoveMetaSchema.optional(),
    })
    .passthrough();

export const ambatuMoveFacilitySchema = z.union([
  z.string().min(1),
  z
    .object({
      id: z.union([z.string(), z.number()]).optional(),
      code: z.string().optional(),
      slug: z.string().optional(),
      name: z.string().optional(),
      label: z.string().optional(),
      category: z.string().nullable().optional(),
    })
    .passthrough(),
]);

export const ambatuMoveGymSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform((v) => String(v)),
    name: z.string().min(1),
    address: z.union([z.string(), z.record(z.any())]).nullable().optional(),
    city: z.string().nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    location: z
      .object({
        latitude: z.number().min(-90).max(90).nullable().optional(),
        longitude: z.number().min(-180).max(180).nullable().optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    distance_km: z.number().nonnegative().nullable().optional(),
    verification_status: z.string().nullable().optional(),
    opening_hours: z.union([z.string(), z.record(z.any()), z.array(z.any())]).nullable().optional(),
    price_info: z.union([z.string(), z.record(z.any())]).nullable().optional(),
    contact: z.union([z.string(), z.record(z.any())]).nullable().optional(),
    facilities: z.array(ambatuMoveFacilitySchema).optional(),
    equipment: z.array(z.union([z.string(), z.record(z.any())])).optional(),
    class_schedule: z.array(z.any()).optional(),
  })
  .passthrough();

export const nourishErrorSchema = z
  .object({
    status: z.number().int().optional(),
    code: z.string().optional(),
    message: z.string().optional(),
    data: z.any().optional(),
  })
  .passthrough();

const optionalNonNegNum = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : null;
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}, z.number().nonnegative().nullable().optional());

const optionalNonNegInt = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  const n = typeof val === 'number' ? val : Number(String(val).trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.trunc(n);
}, z.number().int().nonnegative().optional());

const unwrapDataEnvelope = (val) => {
  if (val && typeof val === 'object' && !Array.isArray(val) && val.data && typeof val.data === 'object' && !Array.isArray(val.data)) {
    return val.data;
  }
  return val;
};

export const nourishNutrientFactsSchema = z.preprocess(
  unwrapDataEnvelope,
  z
    .object({
      caloriesKcal: optionalNonNegNum,
      daily_calories_kcal: optionalNonNegNum,
      calories_kcal: optionalNonNegNum,
      energyKcal: optionalNonNegNum,
      energy_kcal: optionalNonNegNum,
      calories: optionalNonNegNum,
      proteinG: optionalNonNegNum,
      protein_g: optionalNonNegNum,
      protein: optionalNonNegNum,
      carbsG: optionalNonNegNum,
      carbs_g: optionalNonNegNum,
      carbohydratesG: optionalNonNegNum,
      carbohydrates_g: optionalNonNegNum,
      carbs: optionalNonNegNum,
      fatG: optionalNonNegNum,
      fat_g: optionalNonNegNum,
      fat: optionalNonNegNum,
      sugarG: optionalNonNegNum,
      sugar_g: optionalNonNegNum,
      sugar: optionalNonNegNum,
      sodiumMg: optionalNonNegNum,
      sodium_mg: optionalNonNegNum,
      sodium: optionalNonNegNum,
    })
    .passthrough(),
);

export const nourishLinkStatusSchema = z.preprocess(
  unwrapDataEnvelope,
  z
    .object({
      linked: z.boolean(),
      ambatufitUserId: z.string().nullable().optional(),
      linkedAt: z.string().nullable().optional(),
    })
    .passthrough(),
);

export const nourishPlanSchema = z.preprocess(
  unwrapDataEnvelope,
  z
    .object({
      sourceName: z.string().nullable().optional(),
      version: z.union([z.number(), z.string()]).nullable().optional(),
      updatedAt: z.string().nullable().optional(),
      targets: z.record(z.any()).nullable().optional(),
    })
    .passthrough(),
);

export const nourishConflictsSchema = z.union([
  z.array(z.record(z.any())),
  z
    .object({
      conflicts: z.array(z.record(z.any())).optional(),
      items: z.array(z.record(z.any())).optional(),
    })
    .passthrough(),
]);

export const nourishDailyTargetsSchema = z.preprocess(
  unwrapDataEnvelope,
  z
    .object({
      source: z.string().nullable().optional(),
      caloriesKcal: optionalNonNegNum,
      daily_calories_kcal: optionalNonNegNum,
      calories_kcal: optionalNonNegNum,
      energyKcal: optionalNonNegNum,
      energy_kcal: optionalNonNegNum,
      calories: optionalNonNegNum,
      proteinG: optionalNonNegNum,
      protein_g: optionalNonNegNum,
      protein: optionalNonNegNum,
      carbsG: optionalNonNegNum,
      carbs_g: optionalNonNegNum,
      carbohydratesG: optionalNonNegNum,
      carbohydrates_g: optionalNonNegNum,
      carbs: optionalNonNegNum,
      fatG: optionalNonNegNum,
      fat_g: optionalNonNegNum,
      fat: optionalNonNegNum,
      sugarG: optionalNonNegNum,
      sugar_g: optionalNonNegNum,
      sugar: optionalNonNegNum,
      sodiumMg: optionalNonNegNum,
      sodium_mg: optionalNonNegNum,
      sodium: optionalNonNegNum,
      sugarLimitG: optionalNonNegNum,
      sugar_limit_g: optionalNonNegNum,
      max_sugar_g: optionalNonNegNum,
      sodiumLimitMg: optionalNonNegNum,
      sodium_limit_mg: optionalNonNegNum,
      max_sodium_mg: optionalNonNegNum,
    })
    .passthrough(),
);

export const nourishDailySummarySchema = z.preprocess(
  unwrapDataEnvelope,
  z
    .object({
      date: z.string().optional(),
      timezone: z.string().optional(),
      totals: nourishNutrientFactsSchema.nullable().optional(),
      consumed: nourishNutrientFactsSchema.nullable().optional(),
      targets: nourishDailyTargetsSchema.nullable().optional(),
      incompleteCount: optionalNonNegInt,
      incomplete_count: optionalNonNegInt,
    })
    .passthrough(),
);

export const nourishPreferenceSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    sugarLimitG: z.number().nonnegative().nullable().optional(),
    sodiumLimitMg: z.number().nonnegative().nullable().optional(),
    avoidedIngredients: z.array(z.string()).optional(),
  })
  .passthrough();

export const nourishBookingOfferSchema = z
  .object({
    recommended: z.boolean().optional(),
    safetyLevel: z.string().nullable().optional(),
    safetyNotes: z.union([z.array(z.string()), z.string()]).nullable().optional(),
    professionals: z.array(z.record(z.any())).optional(),
  })
  .passthrough();

export const nourishProductSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform((v) => String(v)),
    name: z.string().min(1),
    brand: z.string().nullable().optional(),
    serving: z.string().nullable().optional(),
    servingSize: z.union([z.string(), z.number()]).nullable().optional(),
    servingUnit: z.string().nullable().optional(),
    source: z.string().nullable().optional(),
    nutrients: nourishNutrientFactsSchema.nullable().optional(),
    nutritionFacts: nourishNutrientFactsSchema.nullable().optional(),
    ingredients: z.union([z.array(z.string()), z.string()]).nullable().optional(),
  })
  .passthrough();

export const nourishProductListSchema = z.union([
  z.array(nourishProductSchema),
  z
    .object({
      items: z.array(nourishProductSchema).optional(),
      products: z.array(nourishProductSchema).optional(),
      data: z.array(nourishProductSchema).optional(),
      total: z.number().int().nonnegative().optional(),
      page: z.number().int().nonnegative().optional(),
    })
    .passthrough(),
]);

export const nourishProductAssessmentSchema = z
  .object({
    productId: z.union([z.string(), z.number()]).nullable().optional(),
    status: z.string().nullable().optional(),
    label: z.string().nullable().optional(),
    verdict: z.string().nullable().optional(),
    suitability: z.string().nullable().optional(),
    evidence: z
      .union([z.array(z.union([z.string(), z.record(z.any())])), z.string()])
      .nullable()
      .optional(),
    reasons: z.array(z.string()).nullable().optional(),
    warnings: z.array(z.string()).nullable().optional(),
    nutrients: nourishNutrientFactsSchema.nullable().optional(),
  })
  .passthrough();

export const nourishMealAssessmentSchema = z
  .object({
    status: z.string().nullable().optional(),
    verdict: z.string().nullable().optional(),
    totals: nourishNutrientFactsSchema.nullable().optional(),
    evidence: z
      .union([z.array(z.union([z.string(), z.record(z.any())])), z.string()])
      .nullable()
      .optional(),
    items: z.array(z.record(z.any())).optional(),
  })
  .passthrough();

export const nourishComparisonColumnSchema = z
  .object({
    productId: z.union([z.string(), z.number()]).nullable().optional(),
    product: nourishProductSchema.nullable().optional(),
    assessment: nourishProductAssessmentSchema.nullable().optional(),
    nutrients: nourishNutrientFactsSchema.nullable().optional(),
    status: z.string().nullable().optional(),
    evidence: z
      .union([z.array(z.union([z.string(), z.record(z.any())])), z.string()])
      .nullable()
      .optional(),
  })
  .passthrough();

export const nourishComparisonResponseSchema = z.union([
  z.array(nourishComparisonColumnSchema),
  z
    .object({
      columns: z.array(nourishComparisonColumnSchema).optional(),
      items: z.array(nourishComparisonColumnSchema).optional(),
      products: z.array(nourishComparisonColumnSchema).optional(),
    })
    .passthrough(),
]);

export const nourishCompareInputSchema = z
  .object({
    productIds: z.array(z.union([z.string(), z.number()])).min(2).max(3).optional(),
    products: z.array(z.any()).min(2).max(3).optional(),
  })
  .refine((val) => Boolean(val.productIds?.length || val.products?.length), {
    message: 'Pilih 2 hingga 3 produk untuk dibandingkan.',
  });

export const nourishFavoriteSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    productId: z.union([z.string(), z.number()]).nullable().optional(),
    product: nourishProductSchema.nullable().optional(),
    createdAt: z.string().nullable().optional(),
  })
  .passthrough();

export const nourishFavoriteListSchema = z.union([
  z.array(nourishFavoriteSchema),
  z
    .object({
      items: z.array(nourishFavoriteSchema).optional(),
      data: z.array(nourishFavoriteSchema).optional(),
    })
    .passthrough(),
]);

export const nourishMealPlanSchema = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    date: z.string().optional(),
    mealType: z.string().nullable().optional(),
    items: z.array(z.record(z.any())).optional(),
    totals: nourishNutrientFactsSchema.nullable().optional(),
  })
  .passthrough();

export const nourishMealPlanListSchema = z.union([
  z.array(nourishMealPlanSchema),
  z
    .object({
      items: z.array(nourishMealPlanSchema).optional(),
      data: z.array(nourishMealPlanSchema).optional(),
    })
    .passthrough(),
]);
