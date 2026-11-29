/**
 * Nevrossa Health AI — Local medical coding reference
 *
 * A small, hand-curated list of common primary-care ICD-10-CM diagnosis codes
 * and CPT procedure codes. It is deliberately NOT an official code set: it only
 * exists to catch obvious hallucinated codes in AI suggestions. Anything not
 * found here is surfaced to the user as "unverified, check an official code set"
 * rather than hidden or silently dropped.
 *
 * Descriptions are short plain-language paraphrases, not official descriptors.
 */

export const UNVERIFIED_CODE_NOTE = 'unverified, check an official code set';

const ICD10_CODES = [
  // Infectious, ENT and eye
  ['A09', 'Infectious gastroenteritis and colitis, unspecified'],
  ['B34.9', 'Viral infection, unspecified'],
  ['B35.1', 'Tinea unguium (fungal nail infection)'],
  ['B35.3', 'Tinea pedis (athlete foot)'],
  ['B35.6', 'Tinea cruris (jock itch)'],
  ['B37.0', 'Candidal stomatitis (oral thrush)'],
  ['J06.9', 'Acute upper respiratory infection, unspecified'],
  ['J02.9', 'Acute pharyngitis, unspecified'],
  ['J03.90', 'Acute tonsillitis, unspecified'],
  ['J01.90', 'Acute sinusitis, unspecified'],
  ['J20.9', 'Acute bronchitis, unspecified'],
  ['J18.9', 'Pneumonia, unspecified organism'],
  ['N39.0', 'Urinary tract infection, site not specified'],
  ['N30.00', 'Acute cystitis without hematuria'],
  ['L01.0', 'Impetigo'],
  ['L03.90', 'Cellulitis, unspecified'],
  ['L02.91', 'Cutaneous abscess, unspecified'],
  ['H66.90', 'Otitis media, unspecified, unspecified ear'],
  ['H10.9', 'Conjunctivitis, unspecified'],
  ['H61.20', 'Impacted cerumen, unspecified ear'],
  ['H81.10', 'Benign paroxysmal vertigo, unspecified ear'],
  ['H92.09', 'Otalgia (ear pain), unspecified ear'],

  // Endocrine and metabolic
  ['E10.9', 'Type 1 diabetes mellitus without complications'],
  ['E11.9', 'Type 2 diabetes mellitus without complications'],
  ['E11.65', 'Type 2 diabetes mellitus with hyperglycemia'],
  ['E03.9', 'Hypothyroidism, unspecified'],
  ['E06.9', 'Thyroiditis, unspecified'],
  ['E55.9', 'Vitamin D deficiency, unspecified'],
  ['E66.9', 'Obesity, unspecified'],
  ['E66.01', 'Morbid (severe) obesity due to excess calories'],
  ['E78.5', 'Hyperlipidemia, unspecified'],
  ['E78.0', 'Pure hypercholesterolemia, unspecified'],
  ['E86.0', 'Dehydration'],
  ['E87.6', 'Hypokalemia'],
  ['R73.03', 'Prediabetes'],
  ['R73.09', 'Other abnormal glucose'],

  // Cardiovascular
  ['I10', 'Essential (primary) hypertension'],
  ['I11.9', 'Hypertensive heart disease without heart failure'],
  ['I20.9', 'Angina pectoris, unspecified'],
  ['I25.10', 'Atherosclerotic heart disease of native coronary artery without angina pectoris'],
  ['I48.91', 'Unspecified atrial fibrillation'],
  ['I63.9', 'Cerebral infarction (stroke), unspecified'],
  ['I73.9', 'Peripheral vascular disease, unspecified'],
  ['I87.2', 'Venous insufficiency (chronic) (peripheral)'],
  ['I95.9', 'Hypotension, unspecified'],
  ['R00.2', 'Palpitations'],
  ['R07.9', 'Chest pain, unspecified'],
  ['R55', 'Syncope and collapse'],

  // Respiratory
  ['J30.1', 'Allergic rhinitis due to pollen'],
  ['J30.9', 'Allergic rhinitis, unspecified'],
  ['J31.0', 'Chronic rhinitis'],
  ['J32.9', 'Chronic sinusitis, unspecified'],
  ['J34.2', 'Deviated nasal septum'],
  ['J40', 'Bronchitis, not specified as acute or chronic'],
  ['J44.1', 'Chronic obstructive pulmonary disease with (acute) exacerbation'],
  ['J44.9', 'Chronic obstructive pulmonary disease, unspecified'],
  ['J45.20', 'Mild intermittent asthma, uncomplicated'],
  ['J45.30', 'Mild persistent asthma, uncomplicated'],
  ['J45.40', 'Moderate persistent asthma, uncomplicated'],
  ['J45.909', 'Unspecified asthma, uncomplicated'],
  ['R05.9', 'Cough, unspecified'],
  ['R06.02', 'Shortness of breath'],

  // Gastrointestinal
  ['K21.9', 'Gastro-esophageal reflux disease without esophagitis'],
  ['K29.70', 'Gastritis, unspecified, without bleeding'],
  ['K30', 'Functional dyspepsia'],
  ['K57.30', 'Diverticulosis of large intestine without perforation or abscess without bleeding'],
  ['K58.0', 'Irritable bowel syndrome with diarrhea'],
  ['K58.9', 'Irritable bowel syndrome without diarrhea'],
  ['K59.00', 'Constipation, unspecified'],
  ['K76.0', 'Fatty (change of) liver, not elsewhere classified'],
  ['K80.20', 'Calculus of gallbladder without cholecystitis without obstruction'],
  ['R10.9', 'Unspecified abdominal pain'],
  ['R10.30', 'Lower abdominal pain, unspecified'],
  ['R11.2', 'Nausea with vomiting, unspecified'],
  ['R12', 'Heartburn'],
  ['R19.7', 'Diarrhea, unspecified'],

  // Mental health
  ['F32.0', 'Major depressive disorder, single episode, mild'],
  ['F32.1', 'Major depressive disorder, single episode, moderate'],
  ['F32.9', 'Major depressive disorder, single episode, unspecified'],
  ['F33.0', 'Major depressive disorder, recurrent, mild'],
  ['F41.0', 'Panic disorder without agoraphobia'],
  ['F41.1', 'Generalized anxiety disorder'],
  ['F41.9', 'Anxiety disorder, unspecified'],
  ['F43.10', 'Post-traumatic stress disorder, unspecified'],
  ['F51.01', 'Primary insomnia'],
  ['F90.0', 'Attention-deficit hyperactivity disorder, predominantly inattentive type'],
  ['F90.2', 'Attention-deficit hyperactivity disorder, combined type'],
  ['F90.9', 'Attention-deficit hyperactivity disorder, unspecified type'],

  // Neurology
  ['G43.009', 'Migraine without aura, not intractable, without status migrainosus'],
  ['G43.109', 'Migraine with aura, not intractable, without status migrainosus'],
  ['G43.909', 'Migraine, unspecified, not intractable, without status migrainosus'],
  ['G44.209', 'Tension-type headache, unspecified, not intractable'],
  ['G47.00', 'Insomnia, unspecified'],
  ['G47.33', 'Obstructive sleep apnea (adult) (pediatric)'],
  ['G56.01', 'Carpal tunnel syndrome, right upper limb'],
  ['G56.02', 'Carpal tunnel syndrome, left upper limb'],
  ['R42', 'Dizziness and giddiness'],
  ['R51.9', 'Headache, unspecified'],

  // Musculoskeletal
  ['M06.9', 'Rheumatoid arthritis, unspecified'],
  ['M10.9', 'Gout, unspecified'],
  ['M17.11', 'Unilateral primary osteoarthritis, right knee'],
  ['M17.12', 'Unilateral primary osteoarthritis, left knee'],
  ['M17.9', 'Osteoarthritis of knee, unspecified'],
  ['M19.90', 'Unspecified osteoarthritis, unspecified site'],
  ['M25.50', 'Pain in unspecified joint'],
  ['M25.511', 'Pain in right shoulder'],
  ['M25.512', 'Pain in left shoulder'],
  ['M25.561', 'Pain in right knee'],
  ['M25.562', 'Pain in left knee'],
  ['M25.571', 'Pain in right ankle and joints of right foot'],
  ['M25.572', 'Pain in left ankle and joints of left foot'],
  ['M32.9', 'Systemic lupus erythematosus, unspecified'],
  ['M47.812', 'Spondylosis without myelopathy or radiculopathy, cervical region'],
  ['M51.16', 'Intervertebral disc disorders with radiculopathy, lumbar region'],
  ['M54.2', 'Cervicalgia (neck pain)'],
  ['M54.50', 'Low back pain, unspecified'],
  ['M54.59', 'Other low back pain'],
  ['M54.9', 'Dorsalgia (back pain), unspecified'],
  ['M62.81', 'Muscle weakness (generalized)'],
  ['M65.30', 'Trigger finger, unspecified finger'],
  ['M75.100', 'Unspecified rotator cuff tear or rupture, not specified as traumatic, unspecified shoulder'],
  ['M75.41', 'Impingement syndrome of right shoulder'],
  ['M75.42', 'Impingement syndrome of left shoulder'],
  ['M76.31', 'Iliotibial band syndrome, right leg'],
  ['M76.32', 'Iliotibial band syndrome, left leg'],
  ['M77.10', 'Lateral epicondylitis (tennis elbow), unspecified elbow'],
  ['M79.1', 'Myalgia (muscle pain)'],
  ['M79.604', 'Pain in right leg'],
  ['M79.605', 'Pain in left leg'],
  ['M79.641', 'Pain in right hand'],
  ['M79.642', 'Pain in left hand'],
  ['M79.671', 'Pain in right foot'],
  ['M79.672', 'Pain in left foot'],
  ['S93.401A', 'Sprain of unspecified ligament of right ankle, initial encounter'],
  ['S93.402A', 'Sprain of unspecified ligament of left ankle, initial encounter'],

  // Skin
  ['L20.9', 'Atopic dermatitis, unspecified'],
  ['L23.9', 'Allergic contact dermatitis, unspecified cause'],
  ['L30.9', 'Dermatitis, unspecified'],
  ['L40.0', 'Psoriasis vulgaris'],
  ['L50.9', 'Urticaria (hives), unspecified'],
  ['L60.0', 'Ingrowing nail'],
  ['L70.0', 'Acne vulgaris'],
  ['L72.0', 'Epidermal cyst'],
  ['L84', 'Corns and callosities'],
  ['R21', 'Rash and other nonspecific skin eruption'],
  ['T78.40XA', 'Allergy, unspecified, initial encounter'],
  ['T78.2XXA', 'Anaphylactic shock, unspecified, initial encounter'],

  // Renal and genitourinary
  ['N18.30', 'Chronic kidney disease, stage 3 unspecified'],
  ['N18.9', 'Chronic kidney disease, unspecified'],
  ['N20.0', 'Calculus of kidney'],
  ['N40.1', 'Benign prostatic hyperplasia with lower urinary tract symptoms'],
  ['N52.9', 'Male erectile dysfunction, unspecified'],
  ['N76.0', 'Acute vaginitis'],
  ['N92.0', 'Excessive and frequent menstruation with regular cycle'],
  ['N94.6', 'Dysmenorrhea, unspecified'],

  // Hematology, symptoms and preventive visits
  ['D50.9', 'Iron deficiency anemia, unspecified'],
  ['D64.9', 'Anemia, unspecified'],
  ['H52.4', 'Presbyopia'],
  ['R50.9', 'Fever, unspecified'],
  ['R53.83', 'Other fatigue'],
  ['R60.0', 'Localized edema'],
  ['Z00.00', 'General adult medical examination without abnormal findings'],
  ['Z00.01', 'General adult medical examination with abnormal findings'],
  ['Z23', 'Encounter for immunization'],
  ['Z79.01', 'Long term (current) use of anticoagulants'],
  ['Z79.4', 'Long term (current) use of insulin'],
  ['Z87.891', 'Personal history of nicotine dependence'],
];

const CPT_CODES = [
  // Office and outpatient evaluation and management
  ['99202', 'New patient office visit, straightforward medical decision making, 15-29 minutes'],
  ['99203', 'New patient office visit, low medical decision making, 30-44 minutes'],
  ['99204', 'New patient office visit, moderate medical decision making, 45-59 minutes'],
  ['99205', 'New patient office visit, high medical decision making, 60-74 minutes'],
  ['99211', 'Established patient office visit that may not require a physician'],
  ['99212', 'Established patient office visit, straightforward medical decision making, 10-19 minutes'],
  ['99213', 'Established patient office visit, low medical decision making, 20-29 minutes'],
  ['99214', 'Established patient office visit, moderate medical decision making, 30-39 minutes'],
  ['99215', 'Established patient office visit, high medical decision making, 40-54 minutes'],

  // Hospital and emergency department
  ['99221', 'Initial hospital inpatient or observation care, straightforward or low complexity, 40 minutes'],
  ['99222', 'Initial hospital inpatient or observation care, moderate complexity, 55 minutes'],
  ['99223', 'Initial hospital inpatient or observation care, high complexity, 75 minutes'],
  ['99231', 'Subsequent hospital inpatient or observation care, straightforward or low complexity, 25 minutes'],
  ['99232', 'Subsequent hospital inpatient or observation care, moderate complexity, 35 minutes'],
  ['99233', 'Subsequent hospital inpatient or observation care, high complexity, 50 minutes'],
  ['99281', 'Emergency department visit, straightforward medical decision making'],
  ['99282', 'Emergency department visit, low medical decision making'],
  ['99283', 'Emergency department visit, moderate medical decision making'],
  ['99284', 'Emergency department visit, high medical decision making'],
  ['99285', 'Emergency department visit, high severity with immediate clinical threat'],

  // Preventive medicine
  ['99385', 'Initial preventive medicine evaluation, new patient, 18-39 years'],
  ['99386', 'Initial preventive medicine evaluation, new patient, 40-64 years'],
  ['99387', 'Initial preventive medicine evaluation, new patient, 65 years and older'],
  ['99395', 'Periodic preventive medicine evaluation, established patient, 18-39 years'],
  ['99396', 'Periodic preventive medicine evaluation, established patient, 40-64 years'],
  ['99397', 'Periodic preventive medicine evaluation, established patient, 65 years and older'],

  // Counseling and care management
  ['99401', 'Preventive medicine counseling, approximately 15 minutes'],
  ['99402', 'Preventive medicine counseling, approximately 30 minutes'],
  ['99403', 'Preventive medicine counseling, approximately 45 minutes'],
  ['99404', 'Preventive medicine counseling, approximately 60 minutes'],
  ['99406', 'Smoking and tobacco cessation counseling, 3-10 minutes'],
  ['99407', 'Smoking and tobacco cessation counseling, greater than 10 minutes'],
  ['99408', 'Alcohol or substance use screening and brief intervention, 15-30 minutes'],
  ['99409', 'Alcohol or substance use screening and brief intervention, greater than 30 minutes'],
  ['99441', 'Telephone evaluation and management, 5-10 minutes'],
  ['99442', 'Telephone evaluation and management, 11-20 minutes'],
  ['99443', 'Telephone evaluation and management, 21-30 minutes'],
  ['99453', 'Remote physiologic monitoring setup and patient education'],
  ['99454', 'Remote physiologic monitoring device supply, 30 days'],
  ['99457', 'Remote physiologic monitoring treatment management, first 20 minutes'],
  ['99458', 'Remote physiologic monitoring treatment management, each additional 20 minutes'],
  ['99487', 'Complex chronic care management, 60 minutes'],
  ['99489', 'Complex chronic care management, each additional 30 minutes'],
  ['99490', 'Chronic care management, first 20 minutes'],
  ['99491', 'Chronic care management by a physician or qualified health professional, 30 minutes'],
  ['99495', 'Transitional care management, moderate medical decision complexity'],
  ['99496', 'Transitional care management, high medical decision complexity'],
  ['99497', 'Advance care planning, first 30 minutes'],
  ['99498', 'Advance care planning, each additional 30 minutes'],

  // Immunization administration
  ['90460', 'Immunization administration through 18 years with counseling, first vaccine'],
  ['90461', 'Immunization administration through 18 years with counseling, each additional vaccine'],
  ['90471', 'Immunization administration, first vaccine'],
  ['90472', 'Immunization administration, each additional vaccine'],

  // Laboratory and specimen collection
  ['36415', 'Collection of venous blood by venipuncture'],
  ['36416', 'Collection of capillary blood specimen'],
  ['80048', 'Basic metabolic panel'],
  ['80050', 'General health panel'],
  ['80053', 'Comprehensive metabolic panel'],
  ['80061', 'Lipid panel'],
  ['80076', 'Hepatic function panel'],
  ['81000', 'Urinalysis, non-automated, with microscopy'],
  ['81001', 'Urinalysis, automated, with microscopy'],
  ['81002', 'Urinalysis, non-automated, without microscopy'],
  ['81003', 'Urinalysis, automated, without microscopy'],
  ['82040', 'Albumin, serum'],
  ['82306', 'Vitamin D, 25-hydroxy'],
  ['82607', 'Vitamin B-12'],
  ['82728', 'Ferritin'],
  ['82947', 'Glucose, blood, quantitative'],
  ['82948', 'Glucose, blood, reagent strip'],
  ['83036', 'Hemoglobin A1c'],
  ['84443', 'Thyroid stimulating hormone (TSH)'],
  ['85025', 'Complete blood count with automated differential'],
  ['85027', 'Complete blood count without differential'],
  ['85652', 'Erythrocyte sedimentation rate, automated'],
  ['86140', 'C-reactive protein'],
  ['87070', 'Bacterial culture, any source except urine'],
  ['87086', 'Urine culture, quantitative colony count'],
  ['87426', 'SARS-CoV-2 antigen test'],
  ['87635', 'SARS-CoV-2 amplified probe test'],
  ['87804', 'Influenza rapid antigen test'],
  ['87880', 'Group A streptococcus rapid antigen test'],

  // Cardiology, pulmonary and sleep
  ['93000', 'Electrocardiogram, 12-lead, with interpretation and report'],
  ['93010', 'Electrocardiogram, interpretation and report only'],
  ['93040', 'Rhythm electrocardiogram, 1-3 leads'],
  ['94010', 'Spirometry'],
  ['94060', 'Bronchospasm evaluation with spirometry before and after'],
  ['95806', 'Unattended sleep study'],
  ['95810', 'Polysomnography with sleep staging'],
  ['96127', 'Brief emotional or behavioral assessment'],

  // Injections, splints, wound care and minor procedures
  ['96372', 'Therapeutic injection, intramuscular or subcutaneous'],
  ['20550', 'Injection, single tendon sheath or ligament'],
  ['20551', 'Injection, single tendon origin or insertion'],
  ['20552', 'Trigger point injection, 1-2 muscles'],
  ['20553', 'Trigger point injection, 3 or more muscles'],
  ['20610', 'Arthrocentesis, aspiration or injection, major joint'],
  ['20611', 'Arthrocentesis or injection, major joint, with ultrasound guidance'],
  ['11042', 'Debridement of subcutaneous tissue, 20 square centimeters or less'],
  ['11043', 'Debridement of muscle or fascia, 20 square centimeters or less'],
  ['12001', 'Simple repair of superficial wounds, 2.5 centimeters or less'],
  ['12002', 'Simple repair of superficial wounds, 2.6-7.5 centimeters'],
  ['12004', 'Simple repair of superficial wounds, 7.6-12.5 centimeters'],
  ['12011', 'Simple repair of superficial wounds of the face, 2.5 centimeters or less'],
  ['12013', 'Simple repair of superficial wounds of the face, 2.6-5.0 centimeters'],
  ['17000', 'Destruction of premalignant lesion, first lesion'],
  ['17003', 'Destruction of premalignant lesions, 2-14 lesions'],
  ['17110', 'Destruction of benign lesions, up to 14 lesions'],
  ['17111', 'Destruction of benign lesions, 15 or more lesions'],
  ['29125', 'Application of short arm splint, static'],
  ['29126', 'Application of short arm splint, dynamic'],
  ['29515', 'Application of short leg splint, calf to foot'],
  ['29540', 'Strapping of ankle and/or foot'],
  ['31575', 'Flexible laryngoscopy'],
  ['69210', 'Removal of impacted cerumen, one ear'],
  ['92012', 'Ophthalmological examination, established patient'],
  ['92014', 'Comprehensive ophthalmological examination, established patient'],
  ['92551', 'Pure tone audiometry'],
  ['92557', 'Comprehensive audiometry'],
  ['99000', 'Handling and conveyance of a specimen'],
];

/** ICD-10 lookups ignore case, dots and spaces: "e11.9" and "E119" match. */
function icdKey(code) {
  return String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** CPT lookups keep digits only: "CPT 99213" matches "99213". */
function cptKey(code) {
  return String(code).replace(/[^0-9]/g, '');
}

export const ICD10_REFERENCE = Object.fromEntries(
  ICD10_CODES.map(([code, description]) => [icdKey(code), description])
);

export const CPT_REFERENCE = Object.fromEntries(
  CPT_CODES.map(([code, description]) => [cptKey(code), description])
);

/**
 * Returns the local reference description for a code, or null when the code is
 * not in this small list. A null result does not prove the code is invalid.
 */
export function lookupCodingReference(type, code) {
  if (typeof code !== 'string' || !code.trim()) return null;
  const table = type === 'cpt' ? CPT_REFERENCE : ICD10_REFERENCE;
  const key = type === 'cpt' ? cptKey(code) : icdKey(code);
  return table[key] || null;
}

/**
 * Adds verification metadata to one suggestion. Unknown codes are kept and
 * flagged for human review instead of being removed.
 */
export function verifyCodeSuggestion(type, suggestion) {
  const referenceDescription = lookupCodingReference(type, suggestion?.code);
  const verified = Boolean(referenceDescription);
  return {
    ...suggestion,
    verified,
    referenceDescription,
    verificationNote: verified ? null : UNVERIFIED_CODE_NOTE,
  };
}

/** Verifies every suggestion in both code lists. */
export function verifyCodingSuggestions({ icd10 = [], cpt = [] } = {}) {
  return {
    icd10: icd10.map((suggestion) => verifyCodeSuggestion('icd10', suggestion)),
    cpt: cpt.map((suggestion) => verifyCodeSuggestion('cpt', suggestion)),
  };
}

/** Number of codes in the local reference (used by docs and tests). */
export const REFERENCE_CODE_COUNT = ICD10_CODES.length + CPT_CODES.length;
