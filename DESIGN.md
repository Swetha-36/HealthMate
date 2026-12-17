# HealthMate / MediConnect — Design System & UI/UX Architecture (`DESIGN.md`)

> **Platform:** React Native / Expo (`~58.1.3`) — iOS, Android & Web  
> **App Name:** MediConnect (`mediconnect` in `app.json` / `package.json`, workspace `HealthMate`)  
> **Design Direction:** Clinical Editorial Minimalism (PraanaLoop Light-Mode Palette)  
> **Primary Audience:** Patients managing multi-medicine daily schedules, elderly users, and family caregivers

---

## 1. Brand Personality & Design Principles

MediConnect balances clinical authority with calm, high-legibility warmth so everyday health actions—marking a dose taken, joining a video consultation, or sharing an emergency ID—require minimal cognitive effort.

- **Clarity Over Decoration:** Cool off-white canvas (`#F4F8FA`) separates pure white (`#FFFFFF`) elevated cards without visual noise or heavy gradients.
- **Role-Driven Color Hierarchy:**
  - **Deep Navy (`#112444`)** anchors structural authority: headings, primary typography, Daily Health Overview summary, Emergency Medical ID header, Profile hero banner, active hub tabs, and structural actions (`+ Add Medicine`, `Share Card`).
  - **Deep Teal (`#006E66`)** signals primary interaction, positive progress, active navigation tabs, calendar selection, and clinical confirmation (`Mark Taken`, `Take Now`, `Done`).
  - **Soft Mint (`#DFF6F1` / `#EFFAF7`)** highlights active medication cards, quick-action icon containers, taken badges, snooze pills, and unread notification rows.
  - **Vital Pink (`#B31340` / `#EA204E` / `#FFEDF1`)** is strictly reserved for emergency medical highlights (blood group, allergies, emergency card shortcut, emergency call CTA), missed-dose alerts, destructive actions, and unread dots.
- **Accessibility & Elder-Friendly UX:**
  - Tabular numerals (`fontVariant: ['tabular-nums']`) on adherence metrics and timestamps.
  - Minimum touch targets (`40x40` icon buttons, `42–50dp` CTA heights, `52dp+` bottom tab targets).
  - Reduced-motion awareness via [`useReducedMotion`](src/hooks/useReducedMotion.js) respected in stack transitions and button press springs.

---

## 2. Color System (`src/constants/theme.js`)

All colors are centralized under `COLORS` in [`src/constants/theme.js`](src/constants/theme.js).

### 2.1 Brand, Interaction & Semantic Tokens

| Group | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **Deep Navy** | `navyPrimary` | `#112444` | Main headings, Overview banner, Medical ID header, Profile hero, structural buttons |
| | `navyDark` | `#0C1C37` | Active video call stage (`VideoConsultationScreen`), pressed structural buttons |
| | `navySecondary` | `#263F62` | Informational badges, secondary dark highlights |
| | `navyMuted` | `#344967` | Dividers and progress track background on dark navy containers |
| | `navySoft` | `#E8EEF5` | Scheduled/Upcoming neutral info pills, desktop onboarding frame backdrop |
| **Deep Teal** | `primary` | `#006E66` | Primary filled CTAs, active bottom tab icon/label, focus rings, map pin, `Taken` reminder action |
| | `primaryDark` | `#00564F` | Dark teal accent strokes in onboarding vector art |
| | `primaryPressed` | `#005C55` | Pressed state on `PrimaryButton` |
| | `secondary` | `#00968A` | Active `Switch` track fill, unread notification card border, secondary teal indicator |
| | `tealSecondary` | `#00877D` | Supporting teal interaction accent |
| | `tealProgress` | `#55E2C8` | Progress bar fill & `Taken` metric highlight **exclusively on `#112444` navy surfaces** |
| | `tealOnDark` | `#B9EAE4` | Progress caption & kicker text on `#112444` navy cards |
| **Soft Mint** | `primaryLight` | `#DFF6F1` | Quick action icon tiles, active nav icon pill, doctor avatar halos, `Taken` badge fill |
| | `primarySoft` | `#EFFAF7` | Dashboard hero greeting card, tinted `Card` variant, unread notification background |
| | `secondaryLight` | `#EFFAF7` | Image document tile background, unread alert highlight |
| | `secondaryDark` | `#005E56` | High-contrast teal foreground text on mint surfaces |
| | `mintSoft` | `#F3FBF9` | Completed timeline card background |
| | `mintBorder` | `#B9E4DC` | Borders on mint hero cards, completed cards, avatar frames, and map strokes |
| **Vital Pink** | `pinkBrand` | `#EA204E` | Textless unread indicator dot (`NotificationsScreen`) |
| | `danger` / `dangerText` | `#B31340` | Emergency action text/icons, blood group badge text, missed-dose alerts, notification count badge |
| | `pinkPressed` | `#920F35` | Pressed state on destructive `PrimaryButton` |
| | `dangerBg` | `#FFEDF1` | Emergency quick action fill, blood group badge fill, PDF icon backing, missed/cancelled badge fill |
| | `pinkLight` | `#FFF5F7` | Validation error input fill |
| | `pinkBorder` | `#F5C9D4` | Error/PDF highlight border |
| | `pinkOnDark` | `#FF809C` | Emergency icon accent on dark navy surfaces |
| **Surfaces** | `background` | `#F4F8FA` | Primary app scroll canvas |
| | `surface` | `#FFFFFF` | Cards, headers, bottom navigation bar, modals, inputs |
| | `surfaceSubtle` | `#F8FAFC` | Subtle nested card surface |
| | `surfaceMuted` | `#EDF2F6` | Neutral pill backgrounds (`Skipped`, `Discontinued`, onboarding tags) |
| | `surfaceDark` | `#112444` | Dark summary/ID surfaces |
| **Typography** | `textPrimary` | `#112444` | Titles, medicine names, doctor names, metric values |
| | `textSecondary` | `#50617A` | Body copy, clinical metadata, dosages, specialties |
| | `textMuted` | `#607089` | Placeholders, timestamps, inactive nav labels, captions |
| | `textInverse` | `#FFFFFF` | Text on `#006E66`, `#112444`, `#B31340` buttons |
| | `textMutedOnDark` | `#D5E5EF` | Secondary metadata on `#112444` / `#0C1C37` dark surfaces |
| | `textDisabled` | `#8795A8` | Disabled labels and icons |
| **Borders** | `border` | `#DCE8EB` | Default card and modal sheet borders |
| | `borderLight` | `#E6EEF2` | Hairline row dividers, top bar / bottom nav separators |
| | `borderMuted` | `#EDF2F6` | Inner section hairline dividers |
| | `controlBorder` | `#74869A` | Form input and selector outlines |
| | `switchInactiveTrack` | `#BCC9D4` | Off-state `Switch` track |
| **Status** | `successBg` / `successText` | `#DFF6F1` / `#005E56` | `Taken`, `Active`, `Completed` |
| | `warningBg` / `warningText` / `warningBorder` | `#FFF4DA` / `#80500D` / `#E8CF9E` | `Pending`, `Snoozed`, `Unconfirmed`, permission & demo banners |
| | `infoBg` / `infoText` | `#E8EEF5` / `#263F62` | `Scheduled`, `Upcoming` |
| | `neutralBg` / `neutralText` | `#EDF2F6` / `#50617A` | `Skipped`, `Discontinued` |
| | `disabledBg` / `disabledText` | `#E6ECF1` / `#8795A8` | Disabled buttons and controls |
| **Overlays** | `overlayNavy` | `rgba(17, 36, 68, 0.45)` | Standard bottom-sheet & dialog backdrop |
| | `overlayNavyStrong` | `rgba(12, 28, 55, 0.55)` | Full-screen document preview backdrop |

### 2.2 Contrast Rules Enforced
1. Never place `#FFFFFF` text on Soft Mint (`#DFF6F1` / `#EFFAF7`) or `#55E2C8`; always pair mint backgrounds with `#005E56`, `#006E66`, or `#112444`.
2. Reserve `#55E2C8` (`tealProgress`) strictly for dark navy (`#112444`) surfaces.
3. Text-bearing alert badges (e.g., unread counter in `DashboardHeader`) use `#B31340` (`COLORS.danger`) for WCAG AA contrast with white digits, while textless 8x8 unread dots use `#EA204E` (`COLORS.pinkBrand`).

---

## 3. Typography, Spacing, Radii & Elevation (`src/constants/theme.js`)

### 3.1 Typography Scale (`TYPOGRAPHY`)

| Token | Size / Line Height | Weight | Tracking / Special | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `greeting` | `22 / 28` | `700` | `-0.3` | Personalized greeting on Home Hero (`Good morning, Eleanor`) |
| `h1` | `20 / 26` | `700` | `-0.2` | Screen titles (`AppHeader`, Profile/Doctor names) |
| `h2` | `17 / 23` | `700` | `-0.1` | Section titles & modal titles |
| `h3` | `15 / 21` | `600` | — | Card item titles (medicines, doctors, notifications) |
| `bodyLarge` | `16 / 23` | `400` | — | Large readable form/detail text |
| `bodyMedium` | `14 / 20` | `600` | — | Emphasized body rows |
| `body` | `14 / 20` | `400` | — | Standard descriptions & clinical instructions |
| `label` | `13 / 18` | `600` | — | Form field labels |
| `caption` | `12 / 16` | `500` | — | Metadata, timestamps, subtitles |
| `overline` | `11 / 16` | `700` | `0.7`, `uppercase` | Section overlines (`ProfileScreen`, `AppHeader`) |
| `metricValue` | `20 / 24` | `700` | `tabular-nums` | Summary counters (`HealthMetric`) |

### 3.2 Layout & Shape Tokens

- **Spacing (`SPACING`):** `xs: 4`, `sm: 8`, `md: 12`, `lg: 16` (default horizontal screen padding & card padding), `xl: 20`, `xxl: 24`, `xxxl: 32`.
- **Border Radius (`RADIUS`):** `xs: 6`, `sm: 10`, `md: 14` (inputs, buttons, quick-action tiles), `lg: 18` (cards, summary strips), `xl: 24` (bottom sheets & onboarding hero), `full: 999` (pills, search bar, circular avatars, badges).
- **Icons (`ICON_SIZES`):** `xs: 14`, `sm: 16`, `md: 20`, `lg: 22`, `xl: 26` using `lucide-react-native` outline icons (`strokeWidth: 1.75` inactive, `2.25` active tab).
- **Shadows (`SHADOWS`):** Tinted with `#112444` across `subtle` (opacity `0.04`, radius `4`, Android elevation `1`), `card` (opacity `0.05`, radius `8`, Android elevation `2`), and `elevated` (opacity `0.09`, radius `16`, Android elevation `5`).

---

## 4. Reusable Component Library (`src/components/`)

### 4.1 Core Primitives (`src/components/common/`)
- **[AppHeader.js](src/components/common/AppHeader.js):** White header with `#E6EEF2` bottom hairline, circular `40x40` back action, title/subtitle/overline stack, and optional `rightAction` slot.
- **[BottomNavigation.js](src/components/common/BottomNavigation.js):** Custom 5-tab bar (`Home`, `Medicines`, `Records`, `Appointments`, `Profile`) with safe-area bottom inset, active `#DFF6F1` icon pill capsule, `#006E66` active icon/label, and `#607089` inactive state.
- **[PrimaryButton.js](src/components/common/PrimaryButton.js) & [SecondaryButton.js](src/components/common/SecondaryButton.js) & [Button.js](src/components/common/Button.js):** Spring-animated `Pressable` buttons supporting `primary` (`#006E66` / `#005C55`), `structural` (`#112444` / `#0C1C37`), `danger` (`#B31340` / `#920F35`), `outlined`, `soft`, `md` (`50dp` min-height), `sm` (`42dp` min-height), and loading/disabled states (`#E6ECF1` / `#8795A8`).
- **[Card.js](src/components/common/Card.js):** Surface wrapper supporting `default` (`#FFFFFF`), `tinted` (`#EFFAF7`), and `outlined` (`#FFFFFF` + `#DCE8EB`) variants, optional press handling.
- **[StatusBadge.js](src/components/common/StatusBadge.js) / [Badge.js](src/components/common/Badge.js):** Semantic pill mapping for `Taken`, `Active`, `Confirmed`, `Completed`, `Pending`, `Snoozed`, `Unconfirmed`, `Scheduled`, `Upcoming`, `Skipped`, `Discontinued`, `Cancelled`, `Missed`, plus optional `tone="mint"`.
- **Form & Feedback Controls:** [`CustomInput.js`](src/components/common/CustomInput.js), [`InputField.js`](src/components/common/InputField.js), [`DateField.js`](src/components/common/DateField.js), [`SelectField.js`](src/components/common/SelectField.js), [`ChipSelector.js`](src/components/common/ChipSelector.js), [`SearchBar.js`](src/components/common/SearchBar.js), [`SectionHeader.js`](src/components/common/SectionHeader.js), [`PermissionBanner.js`](src/components/common/PermissionBanner.js), [`EmptyState.js`](src/components/common/EmptyState.js), [`SkeletonLoader.js`](src/components/common/SkeletonLoader.js), [`ConfirmationDialog.js`](src/components/common/ConfirmationDialog.js), [`ConfirmModal.js`](src/components/common/ConfirmModal.js).

### 4.2 Domain Components & Local 3D Doctor Avatar System
- **Dashboard (`src/components/dashboard/`):** `DashboardHeader` (wordmark + notification badge + profile avatar + mint hero greeting card with `DASHBOARD_HERO_DOCTOR`), `HealthMetric`, `QuickActionsRow`, `TimelineItem`.
- **Medicines (`src/components/medicines/`):** `MedicineCard`, `AdherenceChart` (daily/weekly/monthly visualization from actual intake logs), `SnoozeModal`, `MedicineReminderController`.
- **Appointments (`src/components/appointments/`):** `DoctorCard`, `AppointmentCard`, `CalendarPicker`, `FilterSortModal`, `SmartSearchBar`, `AppointmentDetailModal`, `DoctorAvatar`.
- **Records & Profile:** `DocumentCard` (distinguishes `IMAGE`, `PDF`, and `REPORT` visually), `ProfileAvatar` / `Avatar`.
- **Onboarding (`src/components/onboarding/`):** `OnboardingMockups` (interactive previews for Welcome, Patient ID, Family Vault, Doctor Consultation, Pharmacy Refill), `FeatureArt`, `FormSection`, `GoogleAuthButton`.
- **3D Doctor Avatars ([src/utils/doctorMedia.js](src/utils/doctorMedia.js)):** Local PNG assets (`assets/images/doctors/female-doctor-3d.png`, `assets/images/doctors/male-doctor-3d.png`) deterministically mapped by `doctorId` and normalized `doctorName` across Dashboard, Find a Doctor, Doctor Profile, Appointments, Booking, and Onboarding previews, with initials fallback (`getDoctorInitials`) inside Mint-bordered circular frames.

---

## 5. Navigation & Screen Architecture (`src/navigation/`)

```text
NavigationContainer (AppNavigator.js)
├── Auth / Onboarding Stack (initial when !session.signedIn)
│   ├── FeaturesIntro (5-slide swipeable onboarding)
│   ├── Login (includes one-tap Demo Credentials fill)
│   ├── SignUp
│   ├── ForgotPassword
│   ├── PatientDetails (onboarding health intake)
│   └── OnboardingHome
│
├── MainTabs (TabNavigator.js — initial when session.signedIn)
│   ├── Home (HomeScreen)
│   ├── Medicines (MedicinesScreen)
│   ├── HealthRecords ("Records" — HealthRecordsScreen)
│   ├── Appointments (AppointmentsScreen: Discover Doctors + My Appointments)
│   └── Profile (ProfileScreen)
│
└── Pushed & Modal Screens
    ├── AddMedicine / MedicineDetails / MedicineHistory
    ├── MedicineReminder (fullScreenModal) / MedicineReminderSettings
    ├── DoctorProfile / BookAppointment / VideoConsultation / DoctorDashboard
    ├── EditProfile / EmergencyCard / Notifications
```

---

## 6. Screen-by-Screen Visual Blueprint

| Screen | Primary Visual Anchors & Color Roles |
| :--- | :--- |
| **[HomeScreen](src/screens/HomeScreen.js)** | `DashboardHeader` mint greeting hero (`#EFFAF7` / `#B9E4DC`) with 3D doctor portrait; `#112444` Daily Health Overview strip with `#55E2C8` adherence progress bar; 4-column `QuickActionsRow` (Teal/Mint actions + Pink Emergency shortcut); `TimelineItem` dose cards (`Mark Taken` `#006E66`, `Remind Later` Mint, `Skip` `#EDF2F6`); Upcoming Appointments; Health Snapshot |
| **[MedicinesScreen](src/screens/MedicinesScreen.js)** | Navy `#112444` header `+ Add` CTA, `#006E66` active filter segments (`Active` / `Discontinued`), pill `SearchBar`, category filter chips, pharmaceutical `MedicineCard` items, and link to `MedicineHistory` |
| **[MedicineDetailsScreen](src/screens/MedicineDetailsScreen.js) & [MedicineHistoryScreen](src/screens/MedicineHistoryScreen.js)** | Full schedule timings, food instruction tags, adherence stats + `AdherenceChart` (Daily / Weekly / Monthly), intake breakdown (`Taken`, `Skipped`, `Missed`), and Edit / Discontinue actions |
| **[MedicineReminderScreen](src/screens/MedicineReminderScreen.js)** | Full-screen high-legibility reminder modal with large actions: `Taken` (`#006E66`), `Skip` (`#B31340`), `Snooze` (`#112444`) |
| **[AppointmentsScreen](src/screens/AppointmentsScreen.js)** | `#112444` active section switcher (`Find a Doctor` vs `My Appointments`), `SmartSearchBar`, `FilterSortModal`, specialty chips, 3D `DoctorCard` listings, `CalendarPicker`, and `AppointmentCard` with status badges |
| **[DoctorProfileScreen](src/screens/DoctorProfileScreen.js) & [BookAppointmentScreen](src/screens/BookAppointmentScreen.js)** | Mint-framed 3D doctor portrait, clinic vector map preview (`#DFF6F1` / `#006E66` pin), availability slots, consultation type selector (`In-Person` / `Video`), and booking policy notice |
| **[VideoConsultationScreen](src/screens/VideoConsultationScreen.js)** | Dark Navy `#0C1C37` active call stage with floating self-preview (`rgba(12, 28, 55, 0.85)`), `#006E66` consultation controls, and amber `#FFF4DA`/`#E8CF9E` integration notice |
| **[HealthRecordsScreen](src/screens/HealthRecordsScreen.js)** | Document library (`Prescriptions`, `Blood Tests`, `Scan Reports`, `Medical Certificates`, `Other`), kind-coded `DocumentCard` (`IMAGE` `#EFFAF7`, `PDF` `#FFEDF1`/`#B31340`, `REPORT` `#DFF6F1`/`#006E66`), local-storage privacy banner, and preview modal |
| **[EmergencyCardScreen](src/screens/EmergencyCardScreen.js)** | `#112444` Medical ID header with `#FFEDF1`/`#B31340` blood group pill, scoped permission-controlled `react-native-qrcode-svg` card, vital allergies/conditions block, `#B31340` emergency call CTA, `#112444` `Share Card`, `Save Image` (`react-native-view-shot`), and consent `Switch` rows |
| **[ProfileScreen](src/screens/ProfileScreen.js) & [NotificationsScreen](src/screens/NotificationsScreen.js)** | Navy `#112444` Patient Profile summary hero with Vital Pink blood badge, vital/allergy/emergency groups, demo credential reset controls; Notifications inbox with `#EFFAF7` unread cards, `#EA204E` unread dot, and preference sheet |
| **Onboarding ([FeaturesIntroScreen](src/screens/onboarding/FeaturesIntroScreen.js) & Auth)** | 5-slide swipeable intro with animated spring-bounce doctor hero and clinical module mockups, `#112444` `OnboardingHomeScreen` banner, `LoginScreen` demo credential autofill, and `SignUpScreen` / `PatientDetailsScreen` |

---

## 7. Implementation & Technical Guardrails

- **Local Persistence & Future Backend Readiness:** AsyncStorage-backed services in `src/services/` (`storageService`, `profileService`, `medicineService`, `medicineReminderService`, `documentService`, `appointmentService`, `doctorService`, `notificationService`, `authSessionService`, `videoConsultationService`, `seedService`) sit alongside [`src/services/apiClient.js`](src/services/apiClient.js) for clean REST migration.
- **Native Modules (`package.json`):** Uses `expo ~58.1.3`, `react-native 0.88.2`, `@react-navigation/native` + `@react-navigation/bottom-tabs` + `@react-navigation/native-stack`, `lucide-react-native`, `react-native-svg`, `react-native-qrcode-svg`, `react-native-view-shot`, `@react-native-async-storage/async-storage`, `expo-notifications`, `expo-image-picker`, `expo-document-picker`, `expo-file-system`, `expo-media-library`, and `expo-sharing`.
- **Styling Hygiene:** Pure React Native `StyleSheet` using centralized tokens from `src/constants/theme.js`—no raw HTML/CSS or web-only UI kits.
