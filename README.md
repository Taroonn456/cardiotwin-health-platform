# CardioTwin Health Platform

Build a complete, full-stack healthcare AI web application named CardioTwin: An AI-Powered Patient-Specific Cardiac Digital Twin for Cardiac Risk Assessment and Medication Safety.

DESIGN INSPIRATION:
Use https://www.docker.com/ as a design inspiration reference. Create a premium, modern, interactive SaaS website with bold typography, beautiful gradients, subtle animations, glassmorphism used sparingly, interactive cards, scroll animations, clean navigation and excellent responsive design. Do not copy Docker branding or logos. Use a unique CardioTwin identity. Primary palette: deep navy (#071426), electric blue (#2563EB), cyan (#22D3EE), white and subtle violet accents. Use a professional healthcare technology aesthetic.

TECH STACK:
React + TypeScript + Tailwind CSS + shadcn/ui + Framer Motion + React Three Fiber/Three.js + Lucide icons. Use Lovable Cloud or Supabase for authentication, PostgreSQL database, secure user profiles and storage. Implement real backend functionality and database persistence. Do not create buttons that do nothing. Do not use hardcoded fake authentication or claim AI predictions are real if no model is connected.

1. PUBLIC LANDING PAGE (/):
Create an impressive first page with a sticky navbar. Logo: CardioTwin, tagline: Understand Your Heart. Empower Better Decisions. Navigation: Overview, Technology, Insights, Features, About, Login and Sign Up. Hero section: large headline 'Your Heart. Your Digital Twin.' supporting text explaining AI-powered cardiac data analysis, ECG insights, explainable AI and patient-specific cardiac visualization. Include primary CTA 'Get Started' and secondary CTA 'Explore Technology'. Add an animated 3D heart visual or high-quality 3D heart model on the right. Include overview, how it works, technology stack, features, research insights, platform capabilities, privacy and footer sections. Use scroll-triggered animations and interactive hover effects. Clearly state that this is a research prototype and not a medical diagnostic tool.

2. LOGIN PAGE (/login):
Premium centered login form with CardioTwin branding. Fields: Email address and Password. Include required validation, email format validation, password visibility toggle, loading state, helpful error messages, Forgot Password, Login button and link to Sign Up. Connect to real Supabase/Lovable authentication. Redirect authenticated users to /dashboard. Provide Google sign-in only if configured. Never store plaintext passwords.

3. SIGN-UP PAGE (/signup):
Create an attractive registration form with these required fields: Full Name, Mobile Number, Age, Email Address, Location, Password and Confirm Password. Validation: name must contain a valid human-readable name and have at least 2 characters; mobile number must be valid for the selected country code, with India (+91) as default; age must be a valid integer between 18 and 120; email must follow valid email syntax; location is mandatory; password must be at least 8 characters and include uppercase, lowercase, number and special character; confirm password must match. Show inline error messages and success feedback. Add terms and privacy consent checkbox. Prevent duplicate accounts and validate on both frontend and backend. Save non-sensitive profile information in the user_profiles database table. Use secure authentication for credentials. On successful registration, navigate to /dashboard.

4. AUTHENTICATED DASHBOARD (/dashboard):
Build a premium personalized cardiac dashboard. Sidebar navigation: Overview, Digital Twin, ECG Analysis, Clinical Insights, Medication Safety, Reports, Profile and Settings. Top navbar with user avatar, name, notifications and logout. Show welcome message and summary cards for patient profile, heart rate, QTc, latest ECG and assessment status. Include a large interactive 3D anatomical human heart in the center using React Three Fiber. Users can rotate, zoom and inspect the model. Add a subtle heartbeat animation. Display contextual cardiac data panels around the 3D heart. Make the UI spacious and visually rich, with responsive layouts.

5. DIGITAL TWIN (/digital-twin):
Create a dedicated 3D heart experience with a realistic anatomical heart model, rotation, zoom, lighting, labels and interactive anatomical hotspots if supported by the model. Add a patient data panel and visualization of available cardiac measurements. Provide a graceful fallback if the 3D asset is unavailable.

6. ECG ANALYSIS (/ecg):
Allow users to upload supported ECG files, validate file type and size, preview uploaded files, display ECG waveform graphs and show extracted features when actual processing is available. Provide loading, success and error states. Do not fabricate analysis results. Prepare backend integration for a Python FastAPI ECG-processing service.

7. CLINICAL INSIGHTS (/insights):
Display clinical parameters, patient measurements and AI explanation visualizations. Prepare integration for Random Forest/XGBoost and SHAP. Include feature importance charts and explainable prediction panels. Clearly distinguish demonstration data from real model outputs. Never label an unvalidated result as a clinical diagnosis.

8. MEDICATION SAFETY (/medication-safety):
Build a medication information interface with drug search, reference information, QT-related risk information and clinical review warnings. Prepare integration with authoritative medication data. Never recommend starting, stopping or changing medicines. Display sources and last-updated dates.

9. REPORTS (/reports):
Provide patient assessment history, ECG reports and downloadable reports only when actual data exists. Include PDF export functionality.

10. PROFILE AND SETTINGS (/profile and /settings):
Allow users to view and edit name, mobile number, age, email and location with proper validation. Include account security, password reset and logout.

11. AI CARDIAC CHATBOT & VOICE MICROPHONE INPUT:
Integrate a conversational cardiac AI assistant chatbot available across the platform:
- Interactive chat drawer/widget with intelligent cardiac insights, explanation of simulated parameters, and guided navigation.
- Speech-to-text microphone support so users can speak their questions hands-free via the microphone, with live audio recording visualization/transcription and audio controls.

BACKEND AND DATABASE:
Create secure database tables for user_profiles, patients, ecg_records, clinical_data, predictions, explanations, medications and assessment_history. Associate all patient records with authenticated user IDs. Implement row-level security so users can only access their own records. Use proper database relationships, indexes and validation. Store ECG files in private storage with restricted access. Add API-ready architecture for Python FastAPI and future ML model integration. Never expose secret API keys in frontend code. Provide loading, empty, error and success states.

INTERACTIONS:
All navigation links must work. All forms must validate. Login, signup, logout, profile editing, file uploads and database operations must work. Add smooth page transitions, animated counters where appropriate, interactive charts, hover states and responsive mobile navigation. Avoid excessive animation that harms accessibility or performance.

DESIGN QUALITY:
Make the landing page visually comparable in polish and interaction quality to a modern enterprise SaaS website such as Docker.com. Use a strong hero section, large headings, asymmetrical layouts, visual storytelling, subtle gradients, well-designed cards, consistent spacing and professional typography. The authenticated dashboard should look like a premium medical technology platform, not a generic admin template. Add realistic but explicitly labeled sample data only for demonstration purposes. Ensure accessibility, keyboard navigation and mobile responsiveness.

DELIVERABLE:
Generate the complete frontend, backend/database integration, authentication flows, routing, reusable components and working pages. First implement the public landing page and authentication. Then build the authenticated dashboard and remaining modules. Do not stop at a static UI. Test every route, form, authentication flow, database operation and responsive layout. Clearly document any external ML service that still requires deployment.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/dcffd5b8-fbe0-46f9-8bff-337673c47ac5).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
