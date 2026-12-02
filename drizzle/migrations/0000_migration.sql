CREATE TABLE public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  country_code text NOT NULL DEFAULT '+91',
  mobile text NOT NULL CHECK (mobile ~ '^[0-9]{6,15}$'),
  age int NOT NULL CHECK (age BETWEEN 18 AND 120),
  email text NOT NULL,
  location text NOT NULL CHECK (char_length(location) BETWEEN 2 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX user_profiles_mobile_uniq ON public.user_profiles(country_code, mobile);
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated;
GRANT ALL ON public.user_profiles TO service_role;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile select" ON public.user_profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "own profile insert" ON public.user_profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "own profile update" ON public.user_profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb := NEW.raw_user_meta_data;
BEGIN
  IF m ? 'mobile' THEN
    INSERT INTO public.user_profiles(id, full_name, country_code, mobile, age, email, location)
    VALUES (NEW.id, m->>'full_name', coalesce(m->>'country_code','+91'), m->>'mobile', (m->>'age')::int, NEW.email, m->>'location');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.mobile_available(_cc text, _mobile text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.user_profiles WHERE country_code=_cc AND mobile=_mobile)
$$;
GRANT EXECUTE ON FUNCTION public.mobile_available(text,text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER t_profiles_upd BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  display_name text NOT NULL,
  sex text,
  date_of_birth date,
  height_cm numeric, weight_kg numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.patients(user_id);

CREATE TABLE public.ecg_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_size bigint NOT NULL,
  mime_type text,
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','processing','processed','failed')),
  heart_rate numeric, qt_ms numeric, qtc_ms numeric, pr_ms numeric, qrs_ms numeric,
  features jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.ecg_records(user_id, created_at DESC);

CREATE TABLE public.clinical_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  systolic_bp int, diastolic_bp int, heart_rate int, potassium numeric, magnesium numeric,
  cholesterol numeric, diabetes boolean, smoker boolean, notes text,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.clinical_data(user_id, recorded_at DESC);

CREATE TABLE public.predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  ecg_record_id uuid REFERENCES public.ecg_records(id) ON DELETE SET NULL,
  model_name text NOT NULL,
  model_version text,
  risk_score numeric,
  risk_label text,
  is_validated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.predictions(user_id, created_at DESC);

CREATE TABLE public.explanations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  prediction_id uuid NOT NULL REFERENCES public.predictions(id) ON DELETE CASCADE,
  method text NOT NULL DEFAULT 'SHAP',
  feature_importances jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.explanations(user_id);

CREATE TABLE public.assessment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
  kind text NOT NULL,
  summary text NOT NULL,
  data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.assessment_history(user_id, created_at DESC);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['patients','ecg_records','clinical_data','predictions','explanations','assessment_history'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "own rows" ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', t);
  END LOOP;
END $$;

CREATE TABLE public.medications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  drug_class text NOT NULL,
  qt_risk text NOT NULL CHECK (qt_risk IN ('Known risk','Possible risk','Conditional risk','No known QT risk')),
  summary text NOT NULL,
  source_name text NOT NULL,
  source_url text NOT NULL,
  last_updated date NOT NULL
);
GRANT SELECT ON public.medications TO authenticated;
GRANT ALL ON public.medications TO service_role;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read meds" ON public.medications FOR SELECT TO authenticated USING (true);

INSERT INTO public.medications(name, drug_class, qt_risk, summary, source_name, source_url, last_updated) VALUES
('Amiodarone','Antiarrhythmic (Class III)','Known risk','Prolongs repolarization; QT prolongation is an expected effect. Torsades de pointes reported.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Sotalol','Antiarrhythmic (Class III)','Known risk','Dose-dependent QT prolongation; usually started with ECG monitoring.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Azithromycin','Macrolide antibiotic','Known risk','Associated with QT prolongation and rare torsades, particularly with other risk factors.','FDA Drug Safety Communication','https://www.fda.gov/drugs/drug-safety-and-availability','2024-11-01'),
('Ciprofloxacin','Fluoroquinolone antibiotic','Known risk','Fluoroquinolones have been linked to QT prolongation.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Ondansetron','Antiemetic (5-HT3 antagonist)','Known risk','Dose-dependent QT prolongation, especially with IV use.','FDA Drug Safety Communication','https://www.fda.gov/drugs/drug-safety-and-availability','2024-11-01'),
('Haloperidol','Antipsychotic','Known risk','QT prolongation reported, especially with IV or high doses.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Citalopram','SSRI antidepressant','Known risk','Dose-dependent QT prolongation; regulatory dose limits exist.','FDA Drug Safety Communication','https://www.fda.gov/drugs/drug-safety-and-availability','2024-11-01'),
('Hydroxychloroquine','Antimalarial','Known risk','QT prolongation and arrhythmia reported.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Methadone','Opioid analgesic','Known risk','Associated with QT prolongation and torsades, mainly at higher doses.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Quetiapine','Antipsychotic','Conditional risk','QT risk under certain conditions such as overdose or interacting drugs.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Furosemide','Loop diuretic','Conditional risk','May lower potassium/magnesium, which can increase QT risk.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Tamoxifen','Hormone therapy','Possible risk','Some reports of QT prolongation; evidence limited.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Metoprolol','Beta blocker','No known QT risk','Not on QT risk lists; slows heart rate.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Atorvastatin','Statin','No known QT risk','Not on QT risk lists.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15'),
('Paracetamol','Analgesic','No known QT risk','Not on QT risk lists.','CredibleMeds QTdrugs list','https://crediblemeds.org','2025-01-15');