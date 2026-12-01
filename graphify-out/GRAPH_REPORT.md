# Graph Report - CRF-Fleet-management  (2026-12-01)

## Corpus Check
- 1039 files · ~754,704 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 57 file(s) not represented in the graph (top: .css 57)

## Summary
- 6229 nodes · 19171 edges · 210 communities (203 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 344 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f2ec2db4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Uniforms Catalog & Loans
- auth
- ref_next
- Vehicle Detail Types & Header
- ul-scoping.test.ts
- Inventory Page & Modals
- TasksTab.tsx
- Daily Alerts Detection
- Fleet Tracking API Routes
- integration/setup.ts
- DT Vehicle Filters
- requireFleetManager
- Image Compression & Photos
- unauthorizedResponse
- UserCombobox
- isInactive
- User & License Test Seeds
- Fleet Attachments
- Vehicle QR Page
- R2 Storage Client
- Fleet Controls
- tasks.ts
- Fleet Tracking Panel Tabs
- log.ts
- Check-in Tests
- Admin User-UL Management
- contacts.ts
- media-binding.test.ts
- vehicles/page.tsx
- EditVehicleModal.tsx
- vehicleBorrowEligibility.ts
- Mission Report Tests
- contacts/[id]/route.ts
- PdfReader.tsx
- vehicles/[id]/page.tsx
- [id]/checkin/route.ts
- db
- api/expenses/route.ts
- Expense PDF Signature Layout
- MissionWizard.tsx
- Maintenance Utilities
- integration/fleet-tracking-controls.test.ts
- QR Stock Page
- DashboardVehicle
- Media Refs & File Route
- Document Scanner Camera
- Checkout & Push Tests
- overview.ts
- QR Stock Tests
- add-checkout-photos-and-dossier-tickets.test.ts
- Mission Wizard & Drafts
- Fleet Dossiers & Tasks UI (3)
- Expense PDF Sealing
- Root Layout & Banners
- License Lifecycle Tests
- Quad Tracker
- MCP Tokens Admin UI
- push-subscriptions.test.ts
- tokens.ts
- uniforms/page.tsx
- Fleet Tracking Schema
- Document Detection
- MCP Server Tools
- Web Push Client
- Uniform Management UI
- mission-interventions.ts
- ref_testing_library_react
- Uniforms History Cursor
- Demo DB Cloning
- Vehicle Brand Connection
- Bug Report Logger
- DeleteMaintenanceEventModal.tsx
- auth.ts
- inventory-stock-duplicate.test.ts
- Demo Refresh
- Mission Access & Incident Alerts
- Quad Scoring
- media/r2-relocation.ts
- Expense Workflow Roles
- mission-types.ts
- vehicle-photo.test.ts
- Navbar.tsx
- Notification Bell
- attachmentRoutes.ts
- Vehicle Calendar Views
- Demo Read-Only Guard
- Expense R2 Relocation
- Mission Report Updates
- Scanner Detection Tests
- Renault Connect Client
- Calendar Events
- Expense Sealing Chain Tests
- ref_path
- Incremental PDF Signing
- Stats Page & Export
- Admin ULs Tab
- MCP Server Tools (2)
- integration/fleet-tracking-dossiers.test.ts
- maintenanceEventById.test.ts
- users/page.tsx
- Audit Log Tab
- ReferentielTab.tsx
- catalog-build.ts
- Expense Attachments
- unauthorizedResponse
- Expenses Page & Table
- Seasonal Theme Context
- Inventory Adjustments
- Mission Report Creation
- Scanner PDF Output
- api/vehicles/route.ts
- Mission Detail & Supplies (2)
- Scanner Geometry
- Help Page & Demo Toggle
- Fleet Task Attachment Tests
- photos/page.tsx
- Demo Context & Fetch Interceptor
- Expense Sealing Chain Tests (2)
- receipt-keys.ts
- vehicle-connection.ts
- Reservation Slot Picker
- Credentials Crypto
- Line Quads
- Mission Report PDF
- Referentiel Tests
- UL QR Token Tests
- reservations/route.ts
- integration/fleet-tracking-overview.test.ts
- isAdminOrAbove
- mcp/route.ts
- reservations/[id]/route.ts
- VehicleDocumentsField.tsx
- Menu Settings Schema
- Expense Budget Stats
- appointments/route.ts
- Inventory Types
- Login & Env
- SignedReportAppPanel.tsx
- Expense Budgets Modal
- missions/[id]/page.tsx
- Scanner Pick-Best Tests
- process/route.ts
- dt/[id]/route.ts
- FuelBar
- Fun Factor Stats
- Vehicle Calendar Tests
- Inventory CSV Import
- Vehicle Connection Tests
- UniformMyLoansCard.tsx
- add-mission-report-edits.test.ts
- integration/fleet-tracking-tasks.test.ts
- Stats Charts
- Expense Stats PDF
- Fun Factor Tests
- ReferentielChatButton.tsx
- Incident PDF Document
- useUL
- Mission Wizard Tests
- vehicle-documents.test.ts
- ref_vitest
- Stats PDF Document
- expenses.test.ts
- Vehicle Photo
- proxy.ts
- process/route.ts
- Mission Edit Page
- MissionReportEdits.test.tsx
- Step2 Vehicle Tests
- Multi-Select Dropdown
- Calendar Day Span
- EditMaintenanceEventModal.tsx
- SignedReportAppPanel.tsx
- schema-extract.ts
- Unit Test Setup
- Step0ULSelection.test.tsx
- pageTitle.ts
- isAcceptableMediaRef
- UniformLoansTable.tsx
- renault-lib.test.ts
- dossiers.ts
- Add Vehicle Modal Tests
- Navbar Tests
- dt-driver-followups.test.ts
- Maintenance Status
- Referentiel FTS Query
- licenseStatus.ts
- Migration Script Tests (2)
- QuickReturnSection.test.tsx
- VehicleCard.tsx
- budgets.ts
- Route Proxy
- Demo Banner
- Calendar View Switcher
- incident-alert.ts
- demo/server.ts
- QuickReservationSection.test.tsx
- ReservationFormModal.test.tsx
- ExpenseStatsPdfDocument.tsx
- ChartsSection.tsx
- Route Proxy (2)
- add-trip-photos-skipped-in.test.ts
- NextAuth Route Handler
- Auth Exports
- media-server.test.ts
- MarineApprovedOverlay.tsx
- add-dt-structure.test.ts
- add-fleet-tracking.test.ts
- add-resp-vehicule-role.test.ts
- proxy-dt.test.ts
- media-script-env.test.ts

## God Nodes (most connected - your core abstractions)
1. `auth` - 433 edges
2. `unauthorizedResponse()` - 290 edges
3. `forbiddenResponse()` - 284 edges
4. `getErrorMessage()` - 210 edges
5. `db` - 146 edges
6. `withAudit()` - 110 edges
7. `db` - 104 edges
8. `useEscapeKey()` - 98 edges
9. `isSuperAdmin` - 98 edges
10. `seedUser()` - 96 edges

## Surprising Connections (you probably didn't know these)
- `pressKeys()` --indirect_call--> `window()`  [INFERRED]
  src/__tests__/components/KonamiEasterEgg.test.tsx → src/__tests__/integration/dt-driver-reservations.test.ts
- `setViewport()` --indirect_call--> `window()`  [INFERRED]
  src/__tests__/components/NotificationBell.test.tsx → src/__tests__/integration/dt-driver-reservations.test.ts
- `setPermission()` --indirect_call--> `window()`  [INFERRED]
  src/__tests__/components/PushProvider.test.tsx → src/__tests__/integration/dt-driver-reservations.test.ts
- `mockFetch()` --indirect_call--> `window()`  [INFERRED]
  src/__tests__/components/EditVehicleModal.test.tsx → src/__tests__/integration/dt-driver-reservations.test.ts
- `renderModal()` --calls--> `ReservationFormModal()`  [EXTRACTED]
  src/__tests__/components/ReservationFormModal.test.tsx → src/components/vehicle/modals/ReservationFormModal.tsx

## Import Cycles
- 2-file cycle: `src/lib/documentScanner/documentDetection.ts -> src/lib/documentScanner/opencv.ts -> src/lib/documentScanner/documentDetection.ts`

## Communities (210 total, 7 thin omitted)

### Community 0 - "Uniforms Catalog & Loans"
Cohesion: 0.03
Nodes (111): runtime, GET(), POST, postHandler(), GET(), POST, postHandler(), DELETE (+103 more)

### Community 1 - "auth"
Cohesion: 0.06
Nodes (58): AideLayout(), deleteHandler(), patchHandler(), updateBannerSchema, bannerSchema, ensureBannerColumns(), GET(), postHandler() (+50 more)

### Community 2 - "ref_next"
Cohesion: 0.06
Nodes (70): GET(), maxDuration, pdfResponse(), runtime, runtime, Context, ALLOWED_ROLES, GET() (+62 more)

### Community 3 - "Vehicle Detail Types & Header"
Cohesion: 0.06
Nodes (45): ActiveTripBanner(), ActiveTripBannerProps, MaintenanceBanner(), MaintenanceBannerProps, TripHistoryListProps, Trip, Vehicle, formatDate() (+37 more)

### Community 4 - "ul-scoping.test.ts"
Cohesion: 0.06
Nodes (27): DELETE, PATCH, POST, DELETE, POST, DELETE, POST, adminSession (+19 more)

### Community 5 - "Inventory Page & Modals"
Cohesion: 0.03
Nodes (61): InventoryPage(), InvItem, Pagination, AddItemModal(), AddItemModalProps, CATEGORY_OPTIONS, DEFAULT_FORM, CATEGORY_OPTIONS (+53 more)

### Community 6 - "TasksTab.tsx"
Cohesion: 0.08
Nodes (39): Props, DossierModal(), sameIds(), OverviewModal, OverviewModals(), Props, TaskColumn(), TaskDefaults (+31 more)

### Community 7 - "Daily Alerts Detection"
Cohesion: 0.06
Nodes (59): GET(), releaseQuietly(), Draft, scopeSummary(), STATUS_LABELS, ThemeConfig, ThemesTab(), toDraft() (+51 more)

### Community 8 - "Fleet Tracking API Routes"
Cohesion: 0.09
Nodes (44): Context, deleteHandler(), ITEM_NOT_FOUND(), patchHandler(), Context, postHandler(), Context, deleteHandler() (+36 more)

### Community 9 - "integration/setup.ts"
Cohesion: 0.03
Nodes (55): DELETE, PATCH, POST, PATCH, POST, POST, AUDIT_LOG_DDL, AUDIT_LOG_INDEXES (+47 more)

### Community 10 - "DT Vehicle Filters"
Cohesion: 0.07
Nodes (48): DtFilterPanel(), onEndChange(), onRadioKeyDown(), onStartChange(), selectMode(), DtFilterPanelProps, MODES, PeriodError (+40 more)

### Community 11 - "requireFleetManager"
Cohesion: 0.13
Nodes (32): GET(), postHandler(), GET(), postHandler(), postHandler(), Context, deleteHandler(), GET() (+24 more)

### Community 12 - "Image Compression & Photos"
Cohesion: 0.07
Nodes (31): DocumentScanner, ImagePreview(), PhotoPicker(), PhotoPickerProps, bannerLinkStyle, IncidentGuidelines(), itemStyle, linkStyle (+23 more)

### Community 13 - "unauthorizedResponse"
Cohesion: 0.04
Nodes (68): adjustSchema, POST, postHandler(), adjustBatchSchema, deleteHandler(), GET(), patchHandler(), orderedSchema (+60 more)

### Community 14 - "UserCombobox"
Cohesion: 0.07
Nodes (35): QuickReservationCta(), QuickReservationCtaProps, QuickReservationSection(), QuickReservationSectionProps, useReservationEligibility(), UserCombobox(), DEFAULT_RECURRENCE, ReservationFormModal() (+27 more)

### Community 15 - "isInactive"
Cohesion: 0.07
Nodes (36): POST, postHandler(), reportSchema, ALLOWED_ROLES, postHandler(), deleteHandler(), endpointSchema, postHandler() (+28 more)

### Community 16 - "User & License Test Seeds"
Cohesion: 0.04
Nodes (64): DELETE, PATCH, POST, DELETE, POST, PATCH, PATCH, PATCH (+56 more)

### Community 17 - "Fleet Attachments"
Cohesion: 0.07
Nodes (40): Context, DELETE, deleteHandler(), GET(), loadOwnedAttachment(), maxDuration, NOT_FOUND(), runtime (+32 more)

### Community 18 - "Vehicle QR Page"
Cohesion: 0.06
Nodes (29): CheckOutForm(), handleSubmit(), postCheckout(), QRVehiclePage(), QRActions(), ActiveTrip, formatDate(), QRVehicle (+21 more)

### Community 19 - "R2 Storage Client"
Cohesion: 0.12
Nodes (43): legacyKeyOf(), assertR2Configured(), assertUlSegment(), buildExpenseStagingKey(), buildLegacyExpensePublishedKey(), buildVehicleGuideKey(), buildVehiclePhotoKey(), config() (+35 more)

### Community 20 - "Fleet Controls"
Cohesion: 0.07
Nodes (46): AppointmentModal(), AppointmentSaved, Props, ControlsTab(), EMPTY_MESSAGES, Props, toFilter(), appointmentText() (+38 more)

### Community 21 - "tasks.ts"
Cohesion: 0.09
Nodes (44): normalize(), Props, DossierTasks(), Open, NextActionRow(), Props, NextActions(), Props (+36 more)

### Community 22 - "Fleet Tracking Panel Tabs"
Cohesion: 0.06
Nodes (41): Props, FleetTrackingPanel(), plural(), Props, Card, CARDS, CounterKey, OverviewCounters() (+33 more)

### Community 23 - "log.ts"
Cohesion: 0.05
Nodes (44): GET(), querySchema, GET(), runDailyChecks(), Context, maxDuration, runtime, postHandler() (+36 more)

### Community 24 - "Check-in Tests"
Cohesion: 0.05
Nodes (40): POST, PATCH, PATCH, PATCH, DELETE, adminSession, checkIn(), driverSession (+32 more)

### Community 25 - "Admin User-UL Management"
Cohesion: 0.07
Nodes (24): AddUserModal(), AddUserModalProps, DeleteUserModal(), DeleteUserModalProps, ManageUserULsModal(), toggleRoleInRow(), updateRow(), ManageUserULsModalProps (+16 more)

### Community 26 - "contacts.ts"
Cohesion: 0.07
Nodes (51): RFC-2426, GET(), ContactCard(), formatDate(), Props, ContactFormModal(), Props, ContactsTab() (+43 more)

### Community 27 - "media-binding.test.ts"
Cohesion: 0.04
Nodes (38): DELETE, PATCH, POST, DELETE, DELETE, POST, admin, baseBody (+30 more)

### Community 28 - "vehicles/page.tsx"
Cohesion: 0.10
Nodes (21): DtVehicleResults(), FleetStatsRow(), FleetViewToggle(), Props, VehiclesPage(), VehiclesPageContent(), DtFetchWindow, useFleetTrackingView() (+13 more)

### Community 29 - "EditVehicleModal.tsx"
Cohesion: 0.19
Nodes (15): AddVehicleModal(), handleSubmit(), AddVehicleModalProps, EditVehicleModal(), handleSubmit(), applyDocumentChanges(), applyPhotoChange(), PhotoChange (+7 more)

### Community 30 - "vehicleBorrowEligibility.ts"
Cohesion: 0.08
Nodes (32): VehicleDetailHeader(), QuickBorrowCta(), QuickBorrowCtaProps, QuickBorrowSection(), QuickBorrowSectionProps, CalendarReservation, useBorrowEligibility(), fetchReservedByOtherIds() (+24 more)

### Community 31 - "Mission Report Tests"
Cohesion: 0.04
Nodes (36): PATCH, POST, POST, ADMIN_18, ADMIN_4, asUser(), AUTHOR, basePayload (+28 more)

### Community 32 - "contacts/[id]/route.ts"
Cohesion: 0.10
Nodes (24): Context, DELETE, deleteHandler(), NOT_FOUND(), NOT_OWNER(), PATCH, patchHandler(), POST (+16 more)

### Community 33 - "PdfReader.tsx"
Cohesion: 0.11
Nodes (15): PdfReader(), toggleRotated(), PdfReaderProps, readRotatedPreference(), writeRotatedPreference(), ElementSize, PdfDocumentOptions, useElementSize() (+7 more)

### Community 34 - "vehicles/[id]/page.tsx"
Cohesion: 0.05
Nodes (31): VehicleDetailPage(), VehicleDetailPageContent(), handleEndMaintenance(), showToast(), TripHistoryList(), DesinfectionRecord, useVehicleDetail(), VehicleDetailBanners() (+23 more)

### Community 35 - "[id]/checkin/route.ts"
Cohesion: 0.07
Nodes (49): postHandler(), maxDuration, patchHandler(), CheckInForm(), doSubmit(), handleSubmit(), isVehicleConnected(), MileageAnomalyModal() (+41 more)

### Community 36 - "db"
Cohesion: 0.04
Nodes (33): DELETE, PATCH, POST, POST, POST, PATCH, GET(), POST (+25 more)

### Community 37 - "api/expenses/route.ts"
Cohesion: 0.18
Nodes (13): PATCH, expenseReportSchema, GET(), maxDuration, POST, runtime, postHandler(), GET() (+5 more)

### Community 38 - "Expense PDF Signature Layout"
Cohesion: 0.06
Nodes (32): COL, ExpensePdfDocument(), ExpensePdfReportProps, ParsedSignature, styles, ExpenseNotFoundError, generateExpensePdf(), GenerateOptions (+24 more)

### Community 39 - "MissionWizard.tsx"
Cohesion: 0.12
Nodes (23): INITIAL_FORM, MissionFormData, MissionWizardProps, WizardDraft, Step1General(), Step1Props, CrewEndpoints, DEFAULT_CREW_ENDPOINTS (+15 more)

### Community 40 - "Maintenance Utilities"
Cohesion: 0.09
Nodes (33): MaintenanceRecord, getFuelClass(), VehicleDetailGrid(), VehicleDetailGridProps, VehicleCardProps, DetailCard(), DetailCardProps, ctColor() (+25 more)

### Community 41 - "integration/fleet-tracking-controls.test.ts"
Cohesion: 0.14
Nodes (11): PUT, ADMIN_A, ADMIN_B, CHVL_A, list(), mockedAuth, mockedNotify, put() (+3 more)

### Community 42 - "QR Stock Page"
Cohesion: 0.08
Nodes (23): BatchPicker(), formatDate(), Props, CartSummary(), describe(), Props, QRStockPage(), handlePick() (+15 more)

### Community 43 - "DashboardVehicle"
Cohesion: 0.06
Nodes (40): DtFacets, DtVehicleResultsProps, FleetStatsRowProps, QuickReturnCta(), QuickReturnCtaProps, QuickReturnSection(), QuickReturnSectionProps, DashboardVehicle (+32 more)

### Community 44 - "Media Refs & File Route"
Cohesion: 0.11
Nodes (39): badRequest(), canBorrow(), fieldsSchema, optionalField(), PDF_ALLOWED, postHandler(), runtime, TripContext (+31 more)

### Community 45 - "Document Scanner Camera"
Cohesion: 0.07
Nodes (31): canvasUrl(), CORNER_LABELS, CornerAdjuster(), CornerAdjusterProps, DocumentScanner(), handleCapture(), DocumentScannerProps, MODES (+23 more)

### Community 46 - "Checkout & Push Tests"
Cohesion: 0.06
Nodes (26): prodDb, getBackingDtId(), findDtHolderIds(), findDtRecipientIds(), findHomeUlIds(), parseCsv(), deliverWebPush(), insertNotifications() (+18 more)

### Community 47 - "overview.ts"
Cohesion: 0.18
Nodes (16): Props, Props, CONTROL_SOON_DAYS, FleetDossier, buildOverview(), compareDue(), compareNextActions(), computeCounters() (+8 more)

### Community 48 - "QR Stock Tests"
Cohesion: 0.06
Nodes (22): DELETE, POST, POST, ADMIN_A, ADMIN_B, CHVL_A, INACTIF_A, INACTIF_ADMIN_A (+14 more)

### Community 49 - "add-checkout-photos-and-dossier-tickets.test.ts"
Cohesion: 0.15
Nodes (9): migrate(), run, SCRIPT, migrate(), run, SCRIPT, migrate(), run (+1 more)

### Community 50 - "Mission Wizard & Drafts"
Cohesion: 0.11
Nodes (25): QRUnitLocale, QRUnitLocalePage(), initialFormFor(), MissionWizard(), breakdownTotal(), handleDiscardDraft(), handleNext(), handleSubmit() (+17 more)

### Community 51 - "Fleet Dossiers & Tasks UI (3)"
Cohesion: 0.09
Nodes (40): AssigneePicker(), DossierDetail(), Props, DossierItemRow(), Props, DossierItems(), Props, withItems() (+32 more)

### Community 52 - "Expense PDF Sealing"
Cohesion: 0.18
Nodes (30): countItems(), assertRevisionCount(), assertSinglePage(), composePresidentAppearance(), loadReport(), loadSealedBase(), loadStamp(), parseRevisions() (+22 more)

### Community 53 - "Root Layout & Banners"
Cohesion: 0.05
Nodes (24): anton, creepster, inter, metadata, playfair, RootLayout(), viewport, ImpersonationBanner() (+16 more)

### Community 54 - "License Lifecycle Tests"
Cohesion: 0.09
Nodes (19): PATCH, PATCH, PUT, POST, mockedAuth, CLEARED, GRACE_TODAY, json() (+11 more)

### Community 55 - "Quad Tracker"
Cohesion: 0.11
Nodes (24): CameraStatus, Capture, Options, useScannerCamera(), fullFrameQuad(), isStable(), Quad, STABLE_TOLERANCE (+16 more)

### Community 56 - "MCP Tokens Admin UI"
Cohesion: 0.11
Nodes (24): McpClientConfig(), noop(), McpTokenCreateForm(), McpTokenCreateFormProps, VALIDITY_OPTIONS, McpTokenReveal(), McpTokenRevealProps, McpTokensTab() (+16 more)

### Community 57 - "push-subscriptions.test.ts"
Cohesion: 0.25
Nodes (4): DELETE, POST, mockedAuth, validBody

### Community 58 - "tokens.ts"
Cohesion: 0.05
Nodes (40): authCallbacks, clearDt(), syncDtAndActiveUl(), DEFAULT_MCP_TOKEN_VALIDITY_DAYS, generateRawToken(), getMcpToken(), isWellFormedToken(), listMcpTokens() (+32 more)

### Community 59 - "uniforms/page.tsx"
Cohesion: 0.10
Nodes (20): QRUniformsPage(), UniformsPage(), LaundryList(), Props, UniformMyLoansCard(), LABELS, Props, UniformTab (+12 more)

### Community 60 - "Fleet Tracking Schema"
Cohesion: 0.06
Nodes (31): FLEET_ATTACHMENT_DDL, FLEET_ATTACHMENT_TABLE, FLEET_CONTACT_DDL, FLEET_CONTACT_INDEXES, FLEET_CONTACT_TABLE, FLEET_CONTROL_APPOINTMENT_DDL, FLEET_CONTROL_APPOINTMENT_TABLE, FLEET_CONTROL_INDEXES (+23 more)

### Community 61 - "Document Detection"
Cohesion: 0.13
Nodes (25): cannyThresholds(), centroid(), clamp(), classSeparation(), EXACT_EPSILONS, findDocumentQuad(), insideConvex(), isStrongNested() (+17 more)

### Community 62 - "MCP Server Tools"
Cohesion: 0.14
Nodes (24): MCP_API_CATALOG, CatalogRoute, compareSpecificity(), EXCLUDED_API_PREFIXES, findCatalogRoute(), HTTP_METHODS, matchRoute(), normalizeApiPath() (+16 more)

### Community 63 - "Web Push Client"
Cohesion: 0.13
Nodes (30): failureMessage(), isSnoozed(), optOutKey(), PushContext, PushContextValue, PushProvider(), PushStatus, readStorage() (+22 more)

### Community 64 - "Uniform Management UI"
Cohesion: 0.14
Nodes (20): sendJson(), Props, UniformItemEditor(), handleAddSize(), handleArchive(), handleRename(), run(), Props (+12 more)

### Community 65 - "mission-interventions.ts"
Cohesion: 0.17
Nodes (13): BreakdownGroup(), StepInterventionBreakdown(), StepInterventionBreakdownProps, INTERVENTION_LABELS, INTERVENTION_MODE_CATEGORIES, INTERVENTION_MODE_LABELS, INTERVENTION_NATURE_CATEGORIES, INTERVENTION_NATURE_LABELS (+5 more)

### Community 66 - "ref_testing_library_react"
Cohesion: 0.05
Nodes (27): ULQRCodeModal(), UniformQRCodeModal(), checkinItem, checkoutItem, defaultFetchHandler(), dsaItem, getUrl(), defaultFetchHandler() (+19 more)

### Community 67 - "Uniforms History Cursor"
Cohesion: 0.11
Nodes (22): formatDateTime(), EventLine(), FILTERS, pieceLabels(), UniformHistory(), Cursor, decodeCursor(), encodeCursor() (+14 more)

### Community 68 - "Demo DB Cloning"
Cohesion: 0.12
Nodes (22): cloneDatabase(), CloneOptions, CloneSummary, DEMO_META_TABLE, DEMO_SCHEMA_ONLY_TABLES, DemoState, demoStateStatement(), dependencyOrder() (+14 more)

### Community 69 - "Vehicle Brand Connection"
Cohesion: 0.12
Nodes (23): ConnectInput, ConnectSchema, connectVehicle(), CredentialResolution, CryptoConfigError, deleteHandler(), Guard, guardCrypto() (+15 more)

### Community 70 - "Bug Report Logger"
Cohesion: 0.16
Nodes (19): BugReportButton(), handleOpen(), BugReportModal(), BugReportModalProps, ConsoleLogEntry, consoleLogs, getConsoleLogs(), getNetworkLogs() (+11 more)

### Community 71 - "DeleteMaintenanceEventModal.tsx"
Cohesion: 0.38
Nodes (4): DeleteMaintenanceEventModal(), DeleteMaintenanceEventModalProps, baseEvent, renderModal()

### Community 72 - "auth.ts"
Cohesion: 0.05
Nodes (32): GET(), DELETE, DELETE, deleteHandler(), GET(), dayString, PUT, putHandler() (+24 more)

### Community 73 - "inventory-stock-duplicate.test.ts"
Cohesion: 0.18
Nodes (3): POST, ADMIN, mockedAuth

### Community 74 - "Demo Refresh"
Cohesion: 0.10
Nodes (15): maxDuration, maxDuration, POST, DEMO_REFRESH_LOCK_TABLE, acquireLock(), cloneAndPurge(), DEMO_REFRESH_LEASE_MS, DemoRefreshResult (+7 more)

### Community 75 - "Mission Access & Incident Alerts"
Cohesion: 0.15
Nodes (22): GET(), GET(), canAccessFolder(), canAccessMediaKey(), canAccessSignedReport(), canReadAnyMissionReport(), FolderOwner, resolveFolderOwner() (+14 more)

### Community 76 - "Quad Scoring"
Cohesion: 0.11
Nodes (23): distance(), Point, Segment, angleAt(), angleFactor(), clamp01(), MIN_CONTRAST, MIN_CONTRAST_WELL_SUPPORTED (+15 more)

### Community 77 - "media/r2-relocation.ts"
Cohesion: 0.07
Nodes (36): cleanup(), contentTypeOfBody(), deleteLegacyLeftovers(), isReferenced(), KeyMove, KIND_LABELS, planMoves(), readOrphanGuides() (+28 more)

### Community 78 - "Expense Workflow Roles"
Cohesion: 0.17
Nodes (26): checkSigningRights(), GET(), maxDuration, notifyRequester(), patchHandler(), runtime, sealFailure(), signatureImage() (+18 more)

### Community 79 - "mission-types.ts"
Cohesion: 0.26
Nodes (10): missionLeadNameSchema, missionTypeSchema, EditCheckOutModal(), DESINFECTION_MISSION_TYPE, isMissionType(), isVpspVehicleType(), MISSION_TYPES, MissionType (+2 more)

### Community 80 - "vehicle-photo.test.ts"
Cohesion: 0.04
Nodes (36): PATCH, PATCH, POST, GET(), PATCH, POST, DT_UL_IDS, Family (+28 more)

### Community 81 - "Navbar.tsx"
Cohesion: 0.08
Nodes (38): MENU_CONFIGS, MenuConfig, MenusTab(), VISIBILITY_OPTIONS, buildActiveSteps(), closeBurgerMenu(), GuidedTour(), finish() (+30 more)

### Community 82 - "Notification Bell"
Cohesion: 0.08
Nodes (26): NotificationBell(), NotificationBellContent(), subscribeToViewport(), useIsMobile(), usePush(), AppNotification, Loaded, useNotifications() (+18 more)

### Community 83 - "attachmentRoutes.ts"
Cohesion: 0.08
Nodes (40): GET(), ATTACHMENT_INVALID_ERROR, ATTACHMENT_OWNER_TYPES, ATTACHMENT_TOO_LARGE_ERROR, AttachmentKind, AttachmentOwnerType, buildAttachmentKey(), buildTaskAttachmentKey() (+32 more)

### Community 84 - "Vehicle Calendar Views"
Cohesion: 0.17
Nodes (21): CalendarDayView(), CalendarDayViewProps, CalendarEventCard(), CalendarEventCardProps, CalendarWeekView(), CalendarWeekViewProps, SHORT_DAYS, CalendarDay (+13 more)

### Community 85 - "Demo Read-Only Guard"
Cohesion: 0.23
Nodes (13): DEMO_EXTERNAL_WRITE_ROUTES, DEMO_READ_ONLY_ERROR, DEMO_REQUEST_HEADER, EXEMPT_API_PATHS, EXEMPT_API_PREFIXES, isDemoBlockedRequest(), isDemoExemptApi(), isDemoExternalWrite() (+5 more)

### Community 86 - "Expense R2 Relocation"
Cohesion: 0.15
Nodes (12): isRecord(), parseRevisions(), relocatedRevisionKey(), relocateReport(), RelocationDeps, RelocationMove, RelocationOptions, RelocationResult (+4 more)

### Community 87 - "Mission Report Updates"
Cohesion: 0.13
Nodes (23): UpdateMissionReportInput, diffMissionReport(), diffQuantities(), DPS_KEYS, dpsFieldsForUpdate(), DpsKey, Executor, isDpsOrPaps() (+15 more)

### Community 88 - "Scanner Detection Tests"
Cohesion: 0.13
Nodes (20): backgroundLevel(), backgroundRgba(), clutteredWood(), DARK_DESK, Decorator, DIAGONAL, fadeTopEdge(), fillRect() (+12 more)

### Community 89 - "Renault Connect Client"
Cohesion: 0.21
Nodes (12): authenticateBrand(), BrandAuthError, BrandSession, BrandTransientError, ConnectionContext, fetchRenaultVehicleData(), isFresh(), postJson() (+4 more)

### Community 90 - "Calendar Events"
Cohesion: 0.16
Nodes (20): CALENDAR_VIEW_STORAGE_KEY, useCalendarView(), CalendarData, CalendarMaintenance, calendarRangeLabel(), CalendarReservation, CalendarTrip, CalendarVehicle (+12 more)

### Community 91 - "Expense Sealing Chain Tests"
Cohesion: 0.13
Nodes (14): ConcurrentTransitionError, PersistOptions, persistSealed(), PersistSealError, appendRevision(), CURRENT_WORKFLOW_VERSION, SealResult, LEGACY_SIGNATURE_FIELDS (+6 more)

### Community 92 - "ref_path"
Cohesion: 0.10
Nodes (13): resetDemoClientForTests(), availability(), dir, mockedAuth, useFreshDemoDb(), API_DIR, EXEMPT, MUTATING (+5 more)

### Community 93 - "Incremental PDF Signing"
Cohesion: 0.16
Nodes (19): addPlaceholderToField(), assertIncrementalAppend(), buildAppearance(), buildXrefTable(), IncrementalUpdateError, IndirectObject, lastRevisionOf(), outerDict() (+11 more)

### Community 94 - "Stats Page & Export"
Cohesion: 0.11
Nodes (17): diffDays(), DriverOption, getDefaultDates(), StatsPage(), extractFilename(), handleExportCSV(), handleExportPDF(), UlOption (+9 more)

### Community 95 - "Admin ULs Tab"
Cohesion: 0.11
Nodes (12): PhoneNum, UL, ULsTab(), fetchULs(), handleDelete(), handleStampUpload(), handleSubmit(), showToast() (+4 more)

### Community 96 - "MCP Server Tools (2)"
Cohesion: 0.14
Nodes (18): MCP_ASSERTION_HEADER, MCP_ASSERTION_TTL_SECONDS, McpAssertionClaims, McpAssertionPayload, McpReadOnlyError, secret(), sign(), signMcpAssertion() (+10 more)

### Community 97 - "integration/fleet-tracking-dossiers.test.ts"
Cohesion: 0.12
Nodes (17): DELETE, PATCH, POST, DELETE, PATCH, POST, addItem(), ADMIN_A (+9 more)

### Community 98 - "maintenanceEventById.test.ts"
Cohesion: 0.08
Nodes (15): POST, DELETE, PATCH, DELETE, adminSession, afterTasks, mockedAuth, adminLyonSession (+7 more)

### Community 99 - "users/page.tsx"
Cohesion: 0.07
Nodes (22): AdminPage(), canSeeTab(), isTabId(), TAB_IDS, TabId, User, Banner, BannersTab() (+14 more)

### Community 100 - "Audit Log Tab"
Cohesion: 0.15
Nodes (15): AuditLogEntry, AuditLogTab(), AuditLogTabProps, formatDate(), mcpTokenName(), resourceLabel(), summary(), AUDIT_PAGE_SIZE (+7 more)

### Community 101 - "ReferentielTab.tsx"
Cohesion: 0.11
Nodes (13): Phase, ProcessResponse, putWithProgress(), ReferentielStatus, ReferentielTab(), handleFile(), handleResume(), runIndexing() (+5 more)

### Community 102 - "catalog-build.ts"
Cohesion: 0.24
Nodes (14): buildCatalog(), buildSchemas(), CATALOG_FILE, catalogFiles(), exportedMethods(), renderCatalogSource(), renderSchemasSource(), routeFiles() (+6 more)

### Community 103 - "Expense Attachments"
Cohesion: 0.18
Nodes (11): appendJustificatifs(), AttachmentError, collectGarbage(), compressJustificatifImage(), FT_NAME, JustificatifFile, SIG_NAME, stripForeignSignatures() (+3 more)

### Community 104 - "unauthorizedResponse"
Cohesion: 0.05
Nodes (77): deleteHandler(), patchHandler(), patchItemSchema, postHandler(), generateIncidentPdf(), GET(), deleteHandler(), GET() (+69 more)

### Community 105 - "Expenses Page & Table"
Cohesion: 0.14
Nodes (22): ExpenseDetailSidebar(), ExpenseDetailSidebarProps, ExpensesFilters(), ExpensesFiltersProps, ExpensesHeader(), ExpensesHeaderProps, ExpensesTable(), ExpensesTableProps (+14 more)

### Community 106 - "Seasonal Theme Context"
Cohesion: 0.15
Nodes (14): FALLBACK, SeasonalThemeToggle(), THEME_ICONS, ActiveTheme, readHidden(), SeasonalThemeContext, SeasonalThemeContextValue, SeasonalThemeProvider() (+6 more)

### Community 107 - "Inventory Adjustments"
Cohesion: 0.14
Nodes (11): compareFefo(), FEFO_ORDER_BY, ItemBatchState, PlanStockMovementResult, RESYNC_ITEM_QUANTITY_SQL, SqlExecutor, StockMovement, Batch (+3 more)

### Community 108 - "Mission Report Creation"
Cohesion: 0.11
Nodes (25): accidentDetailsToStore(), CreateMissionReportInput, createMissionReportSchema, dpsFieldsToStore(), effectiveSignedReportMode(), hasDuplicateCategory(), insertMissionReport(), InsertMissionReportResult (+17 more)

### Community 109 - "Scanner PDF Output"
Cohesion: 0.18
Nodes (14): buildPdf(), COMPRESSION_STEPS, encodeCanvasToJpeg(), EncodedPage, MAX_SCAN_BYTES, MAX_SCAN_PAGES, PageEncoder, pagesToPdfFile() (+6 more)

### Community 110 - "api/vehicles/route.ts"
Cohesion: 0.16
Nodes (16): GET(), deleteHandler(), dynamic, MaintenanceEventRow, patchHandler(), resolveMaintenanceEvent(), ResolveResult, updateMaintenanceEventSchema (+8 more)

### Community 111 - "Mission Detail & Supplies (2)"
Cohesion: 0.15
Nodes (13): STEP3_CATEGORIES, Step3Props, Step3Supplies(), Step4Oxygen(), Step4Props, EXTERNAL_VEHICLES, MISSION_TYPE_LABELS, SUPPLIES_BY_CATEGORY (+5 more)

### Community 112 - "Scanner Geometry"
Cohesion: 0.19
Nodes (15): validQuad(), blendQuads(), cross(), dot(), estimateAspectRatio(), isConvexQuad(), MAX_OUTPUT_DIMENSION, orderCorners() (+7 more)

### Community 113 - "Help Page & Demo Toggle"
Cohesion: 0.15
Nodes (9): AidePage(), PhoneNum, UL, DemoRefreshButton(), RefreshResponse, successMessage(), useDemoMode(), demo (+1 more)

### Community 114 - "Fleet Task Attachment Tests"
Cohesion: 0.12
Nodes (15): POST, ADMIN_A, ADMIN_B, bucket, CHVL_A, EXE, mockedAuth, mockedDelete (+7 more)

### Community 115 - "photos/page.tsx"
Cohesion: 0.09
Nodes (34): MissionPhotosPage(), PhotoPostsFilters(), PhotoPostsFiltersProps, formatPostDate(), formatPostHours(), photoLabel(), PhotoPostsList(), PhotoPostsListProps (+26 more)

### Community 116 - "Demo Context & Fetch Interceptor"
Cohesion: 0.19
Nodes (15): DemoContext, DemoContextType, DemoProvider(), DemoStatus, purgeLegacyDemoDb(), readDemoStatus(), setDemoCookie(), pathnameOf() (+7 more)

### Community 117 - "Expense Sealing Chain Tests (2)"
Cohesion: 0.16
Nodes (9): allMatches(), countPages(), derLength(), extractSignatures(), readPdfString(), realPageCount(), SignatureInfo, VerifyReport (+1 more)

### Community 118 - "receipt-keys.ts"
Cohesion: 0.19
Nodes (11): POST, isStagingIdSignedFor(), issueStagingId(), normalizeReceiptKeys(), secret(), signature(), rejectedReceiptKeys(), mockedAuth (+3 more)

### Community 119 - "vehicle-connection.ts"
Cohesion: 0.22
Nodes (10): ACTIVE_STATUSES, FetchOptions, getRenaultVehicleData(), markCredentialConnected(), markCredentialError(), resolveVehicleConnection(), VehicleNotConnectedError, baseline (+2 more)

### Community 120 - "Reservation Slot Picker"
Cohesion: 0.15
Nodes (11): CalendarMaintenance, CalendarReservation, CalendarTrip, daysBetween(), monthKeyOf(), ReservationSlotPicker(), ReservationSlotPickerProps, toDayKey() (+3 more)

### Community 121 - "Credentials Crypto"
Cohesion: 0.26
Nodes (12): AAD, decryptSecret(), decryptWith(), encryptSecret(), keyFingerprint(), needsRewrap(), ParsedPayload, parsePayload() (+4 more)

### Community 122 - "Line Quads"
Cohesion: 0.44
Nodes (10): angleGap(), clusterLines(), distanceToLine(), dominantAngle(), intersect(), Line, pairs(), quadsFromSegments() (+2 more)

### Community 123 - "Mission Report PDF"
Cohesion: 0.14
Nodes (20): CELLS, decodePngDataUrl(), drawCell(), DrawContext, drawParagraph(), drawSignature(), fillMissionReportPdf(), fitLine() (+12 more)

### Community 124 - "Referentiel Tests"
Cohesion: 0.16
Nodes (14): POST, POST, ADMIN, asSession(), attempts, extraction, head, importReferentiel() (+6 more)

### Community 125 - "UL QR Token Tests"
Cohesion: 0.12
Nodes (10): DELETE, POST, ADMIN, CHVL, mockedAuth, ADMIN, CADRE, CHVL (+2 more)

### Community 126 - "reservations/route.ts"
Cohesion: 0.07
Nodes (35): GET(), maxDuration, runtime, GET(), GET(), DELETE, deleteHandler(), findVehicleByName() (+27 more)

### Community 127 - "integration/fleet-tracking-overview.test.ts"
Cohesion: 0.12
Nodes (15): GET(), GET(), getVehicleHistory(), listDossiers(), loadUlOverview(), dossierHasVehicleSql(), enrich(), listTasks() (+7 more)

### Community 128 - "isAdminOrAbove"
Cohesion: 0.10
Nodes (29): DELETE, deleteHandler(), patchHandler(), updateRolesSchema, bulkULSchema, patchHandler(), putHandler(), ulAssignSchema (+21 more)

### Community 129 - "mcp/route.ts"
Cohesion: 0.10
Nodes (26): authenticatedHandler, authExtra(), handler(), invalidArguments(), McpAuthExtra, mcpHandler, portable(), unauthenticated (+18 more)

### Community 130 - "reservations/[id]/route.ts"
Cohesion: 0.14
Nodes (19): deleteHandler(), patchHandler(), PUT, putHandler(), sameEmail(), updateReservationSchema, deleteHandler(), isGroupOutsideUl() (+11 more)

### Community 131 - "VehicleDocumentsField.tsx"
Cohesion: 0.13
Nodes (20): buttonStyle, DocumentChanges, DocumentToRemove, NO_DOCUMENT_CHANGES, secondary, VehicleDocumentsField(), handleFiles(), formatGuideSize() (+12 more)

### Community 132 - "Menu Settings Schema"
Cohesion: 0.43
Nodes (4): CHECK_VALUES, menuSettingNeedsRebuild(), menuSettingTableDdl(), rebuildMenuSettingTable()

### Community 133 - "Expense Budget Stats"
Cohesion: 0.25
Nodes (8): COLORS, ExpenseStatsBudgetBlock(), ExpenseStatsBudgetBlockProps, ExpenseStatsSection(), ExpenseStatsSectionProps, ExpenseStatsDataResult, byBudget, mockData

### Community 134 - "appointments/route.ts"
Cohesion: 0.17
Nodes (23): badRequest(), createLinkedTask(), putHandler(), GET(), AppointmentInput, countControls(), parisDay(), AppointmentRow (+15 more)

### Community 135 - "Inventory Types"
Cohesion: 0.14
Nodes (14): InvBagTemplate, InvBagTemplateDetail, InvBagTemplateEntry, InventoryItem, InventoryKPIs, InventoryLot, InventoryTransferPayload, InvGroupe (+6 more)

### Community 136 - "Login & Env"
Cohesion: 0.20
Nodes (8): DEV_ROLES, LoginPage(), resolveCallbackUrl(), isDev, isPreview, isProd, PREVIEW_ACCOUNTS, PreviewAccountKey

### Community 137 - "SignedReportAppPanel.tsx"
Cohesion: 0.12
Nodes (17): formatDate(), ReportSignatures, SignedCard(), SignedReportAppPanel(), SignedReportAppPanelProps, Signer, SignedReportPhotoPanel(), SignedReportPhotoPanelProps (+9 more)

### Community 138 - "Expense Budgets Modal"
Cohesion: 0.19
Nodes (11): Budget, ExpenseBudgetsModal(), handleArchive(), handleCreate(), handleRename(), readError(), ExpenseBudgetsModalProps, BUDGETS (+3 more)

### Community 139 - "missions/[id]/page.tsx"
Cohesion: 0.05
Nodes (40): boolLabel(), DetailTab, InterventionCard(), MissionDetail, MissionDetailPage(), SIGNED_REPORT_MODE_LABELS, SupplyEntry, DATE_TIME (+32 more)

### Community 140 - "Scanner Pick-Best Tests"
Cohesion: 0.14
Nodes (8): Scored, isPlausible(), QuadScore, BELOW_HEADER, MAT, SHEET, fillRect(), strokeRect()

### Community 141 - "process/route.ts"
Cohesion: 0.11
Nodes (14): countPages(), ExtractedPage, ExtractOptions, extractPages(), isTextItem(), loadPdfjs(), openDocument(), OpenedDocument (+6 more)

### Community 142 - "dt/[id]/route.ts"
Cohesion: 0.20
Nodes (17): deleteHandler(), findDeleteBlocker(), FLEET_TRACKING_TABLES, patchHandler(), RouteContext, GET(), postHandler(), DTsTabProps (+9 more)

### Community 143 - "FuelBar"
Cohesion: 0.25
Nodes (8): FuelBar(), FuelBarProps, getFuelColor(), LABELS, TICK_POSITIONS, EditMetricsModal(), EditMetricsModalProps, mockVehicle

### Community 144 - "Fun Factor Stats"
Cohesion: 0.19
Nodes (11): DominanceItem, FunFactor(), FunFactorProps, getFirstName(), getMessage(), pickByHash(), TIER_65, TIER_75 (+3 more)

### Community 145 - "Vehicle Calendar Tests"
Cohesion: 0.15
Nodes (7): calendarPayload(), mockCalendarData, mockFetch(), { mockUseSession }, now, reservationDay, reservationDayEnd

### Community 146 - "Inventory CSV Import"
Cohesion: 0.20
Nodes (8): CSV_COLUMNS, CsvLineError, isRealIsoDate(), MAX_DATA_ROWS, ParsedRow, ParseStockCsvResult, rowSchema, ImportStockFromCsvParams

### Community 147 - "Vehicle Connection Tests"
Cohesion: 0.15
Nodes (8): DELETE, PATCH, POST, ADMIN, ADMIN_OTHER_UL, CHVL, mockedAuth, mockedFetch

### Community 148 - "UniformMyLoansCard.tsx"
Cohesion: 0.14
Nodes (15): notifyUniformsChanged(), UNIFORMS_CHANGED_EVENT, markWashed(), Props, ReturnUniformModal(), handleSubmit(), Props, UniformCatalog() (+7 more)

### Community 149 - "add-mission-report-edits.test.ts"
Cohesion: 0.18
Nodes (7): THEME_KEYS, migrate(), run, SCRIPT, ASSET_DIRS, parseRules(), Rule

### Community 150 - "integration/fleet-tracking-tasks.test.ts"
Cohesion: 0.11
Nodes (17): GET(), DELETE, PATCH, POST, listAssignableManagers(), ADMIN_A, ADMIN_B, bucket (+9 more)

### Community 151 - "Stats Charts"
Cohesion: 0.19
Nodes (9): DriverBreakdown(), DriverBreakdownProps, KPICards(), KPICardsProps, StatsData, UlBreakdown(), UlBreakdownProps, VehicleBreakdownProps (+1 more)

### Community 152 - "Expense Stats PDF"
Cohesion: 0.26
Nodes (9): aggregateByBudget(), BUDGET_LABEL_NA, BUDGET_LABEL_UNKNOWN, ExpenseItemForBudget, ExpenseStatsFilters, fetchExpenseStatsData(), parseExpenseItemsForBudget(), executeMock (+1 more)

### Community 153 - "Fun Factor Tests"
Cohesion: 0.21
Nodes (10): computeDominanceItems(), DominanceItem, DriverEntry, getFirstName(), getMessage(), pickByHash(), TIER_65, TIER_75 (+2 more)

### Community 154 - "ReferentielChatButton.tsx"
Cohesion: 0.12
Nodes (13): ReferentielChatButton(), Exchange, ReaderTarget, REFERENTIEL_DISCLAIMER, ReferentielChatPanel(), ReferentielChatPanelProps, SearchResult, HighlightSegment (+5 more)

### Community 155 - "Incident PDF Document"
Cohesion: 0.18
Nodes (11): AccidentDetails, Actions, Context, Damages, FlashDetails, IncidentPdfDocument(), IncidentReport, PdfVehicleSVG() (+3 more)

### Community 156 - "useUL"
Cohesion: 0.14
Nodes (17): BannerItem, CommunicationBanner(), matchesPath(), DTEntry, ULContext, ULContextValue, ULEntry, ULProvider() (+9 more)

### Community 157 - "Mission Wizard Tests"
Cohesion: 0.27
Nodes (9): chooseAttachment(), fillStep1(), getUrl(), goToLastStep(), goToSignedReportStep(), mockedUpload, mockFetch(), mockPush (+1 more)

### Community 158 - "vehicle-documents.test.ts"
Cohesion: 0.12
Nodes (14): POST, ADMIN, ADMIN_OTHER_UL, asSession(), bucket, INACTIVE, mockedAuth, params() (+6 more)

### Community 159 - "ref_vitest"
Cohesion: 0.05
Nodes (17): DELETE, PATCH, PATCH, POST, CalendarTrip, mockedAuth, mockedPush, mockedAuth (+9 more)

### Community 160 - "Stats PDF Document"
Cohesion: 0.33
Nodes (9): fmtDate(), fmtDateShort(), Footer(), SectionTitle(), StatsPdfDocument(), StatsPdfProps, styles, TableHeaderRow() (+1 more)

### Community 161 - "expenses.test.ts"
Cohesion: 0.12
Nodes (10): DELETE, clearR2Spies(), makePatchRequest(), mockedAuth, SID_OTHER, SID_PRES, SID_STD, SIG (+2 more)

### Community 162 - "Vehicle Photo"
Cohesion: 0.36
Nodes (6): hasAcceptedPhotoSignature(), isWebp(), MAX_PHOTO_SIZE, PHOTO_INVALID_ERROR, startsWith(), storedPhotoContentType()

### Community 163 - "proxy.ts"
Cohesion: 0.24
Nodes (14): isApiPath(), isDemoEligibleApi(), DT_API_EXACT, DT_API_PREFIXES, DT_API_READ_PREFIXES, DT_PAGE_PREFIXES, isDtAllowedApi(), isDtAllowedPage() (+6 more)

### Community 164 - "process/route.ts"
Cohesion: 0.24
Nodes (12): activate(), deleteObjectQuietly(), markFailed(), maxDuration, postHandler(), processSchema, r2Source(), readTitles() (+4 more)

### Community 165 - "Mission Edit Page"
Cohesion: 0.33
Nodes (6): EditMissionPage(), LOAD_ERRORS, LoadError, ReportForEditPage, MissionReportForEdit, reportToWizardState()

### Community 166 - "MissionReportEdits.test.tsx"
Cohesion: 0.19
Nodes (8): AttachmentTag(), hasIncidents(), MissionReport, MissionsTable(), MissionsTableProps, formData, mockUseSession, push

### Community 167 - "Step2 Vehicle Tests"
Cohesion: 0.22
Nodes (5): Step2Vehicle(), baseData, drivers, sessionMock, vehicles

### Community 168 - "Multi-Select Dropdown"
Cohesion: 0.25
Nodes (4): MultiSelectDropdown(), Option, Props, options

### Community 169 - "Calendar Day Span"
Cohesion: 0.39
Nodes (4): formatHour(), getDaySpanLabel(), isSameLocalDay(), overlapsDay()

### Community 170 - "EditMaintenanceEventModal.tsx"
Cohesion: 0.33
Nodes (6): EditMaintenanceEventModal(), EditMaintenanceEventModalProps, pad(), splitLocal(), baseEvent, renderModal()

### Community 171 - "SignedReportAppPanel.tsx"
Cohesion: 0.15
Nodes (15): ElectronicSignatureModal(), ElectronicSignatureModalProps, ENCRE, SignatureData, BudgetOption, ExpenseForm(), ExpenseFormProps, ExpenseItem (+7 more)

### Community 172 - "schema-extract.ts"
Cohesion: 0.35
Nodes (9): analyseFile(), collect(), extractRouteSchemas(), FileSchemas, identifiersIn(), isLiteral(), resolveModule(), rootIdentifier() (+1 more)

### Community 173 - "Unit Test Setup"
Cohesion: 0.33
Nodes (4): db, seedTrip(), seedUser(), seedVehicle()

### Community 174 - "Step0ULSelection.test.tsx"
Cohesion: 0.20
Nodes (5): Step0Props, Step0ULSelection(), ULOption, baseData, UL_FIXTURE

### Community 175 - "pageTitle.ts"
Cohesion: 0.42
Nodes (8): applyFicheNames(), coverTitle(), ficheCodeOf(), normalizeFicheCode(), pageTitle(), SplitPage, splitPageHeader(), titleOfHeaderLine()

### Community 176 - "isAcceptableMediaRef"
Cohesion: 0.31
Nodes (7): updateIncidentSchema, incidentSchema, checkInSchema, checkOutSchema, isAcceptableMediaRef(), validCheckIn, validCheckOut

### Community 177 - "UniformLoansTable.tsx"
Cohesion: 0.33
Nodes (6): UniformLoansTable(), HISTORY_PAGE_SIZE, UL_LOANS_LIMIT, UlLoanRow, BASE, OPEN

### Community 178 - "renault-lib.test.ts"
Cohesion: 0.25
Nodes (6): __clearSessionCache(), VinNotOnAccountError, jsonResponse(), mockFullAuthFlow(), seedConnection(), seedCredential()

### Community 179 - "dossiers.ts"
Cohesion: 0.06
Nodes (61): DossierHeader(), DossierListItem(), DossierSelect(), Props, DossiersTab(), STATUS_FILTERS, ACTIVE_STATUSES, DossierStatusControl() (+53 more)

### Community 180 - "Add Vehicle Modal Tests"
Cohesion: 0.36
Nodes (6): choosePhoto(), defaultFetchHandler(), fieldInput(), fieldSelect(), fillRequiredFields(), getUrl()

### Community 181 - "Navbar Tests"
Cohesion: 0.20
Nodes (9): mockDetachDevice, mockDTs, mockGetVisibility, mockSeasonal, mockSignOut, mockSwitchDT, mockSwitchUL, mockUL (+1 more)

### Community 182 - "dt-driver-followups.test.ts"
Cohesion: 0.05
Nodes (29): DELETE, PATCH, DELETE, PATCH, POST, SCHEDULED_ALERT_DDL, SCHEDULED_ALERT_TABLE, demoDb (+21 more)

### Community 183 - "Maintenance Status"
Cohesion: 0.43
Nodes (5): isMaintenanceClosed(), isMaintenanceEditable(), cases, futureISO, pastISO

### Community 184 - "Referentiel FTS Query"
Cohesion: 0.43
Nodes (5): buildFtsQuery(), fold(), quote(), STOP_WORDS, SYNONYM_GROUPS

### Community 185 - "licenseStatus.ts"
Cohesion: 0.36
Nodes (7): getLicenseStatus(), INVALIDATION_GRACE_DAYS, LicenseRow, LicenseStatus, VALIDATION_VALIDITY_DAYS, daysFromToday(), row()

### Community 186 - "Migration Script Tests (2)"
Cohesion: 0.32
Nodes (6): client(), documents(), ROOT, SCRIPT, seedVehicles(), tmpDir

### Community 187 - "QuickReturnSection.test.tsx"
Cohesion: 0.28
Nodes (5): DashboardTrip, makeTrip(), makeVehicle(), mockFetch, renderSection()

### Community 188 - "VehicleCard.tsx"
Cohesion: 0.39
Nodes (7): formatDtDateTime(), formatDtDay(), getFuelClass(), statusClass, statusLabels, VehicleCard(), vehiclePhotoUrl()

### Community 189 - "budgets.ts"
Cohesion: 0.29
Nodes (5): BudgetExecutor, BudgetReader, DEFAULT_EXPENSE_BUDGETS, ExpenseBudget, seedDefaultBudgets()

### Community 191 - "Demo Banner"
Cohesion: 0.47
Nodes (3): DemoBanner(), DEMO_SIMULATED_EVENT, demo

### Community 192 - "Calendar View Switcher"
Cohesion: 0.40
Nodes (5): CalendarViewSwitcher(), CalendarViewSwitcherProps, VIEWS, CALENDAR_VIEW_LABELS, CalendarViewMode

### Community 193 - "incident-alert.ts"
Cohesion: 0.29
Nodes (7): resolveAuthorHomeUlId(), INCIDENT_FLAG_LABELS, INCIDENT_FLAGS, IncidentAlertReport, IncidentFlag, IncidentFlagValues, resolveAlertUlId()

### Community 194 - "demo/server.ts"
Cohesion: 0.24
Nodes (12): resolveClient(), isDemoDbConfigured(), isDemoDbSameAsProd(), normalizeDbUrl(), getDemoClient(), hasDemoHeader(), isDemoRequest(), cookieState (+4 more)

### Community 195 - "QuickReservationSection.test.tsx"
Cohesion: 0.32
Nodes (6): ctaButton(), makeVehicle(), mockFetch, NEVER, renderSection(), waitForCta()

### Community 196 - "ReservationFormModal.test.tsx"
Cohesion: 0.29
Nodes (4): fillSimpleSlot(), formInputs(), mockFetch, renderModal()

### Community 197 - "ExpenseStatsPdfDocument.tsx"
Cohesion: 0.40
Nodes (5): generateExpensePdf(), ExpenseStatsPdfDocument(), ExpenseStatsPdfProps, formatDateFr(), styles

### Community 198 - "ChartsSection.tsx"
Cohesion: 0.40
Nodes (5): ChartsSection, ChartsSection(), ChartsSectionProps, getFirstName(), PIE_COLORS

### Community 200 - "add-trip-photos-skipped-in.test.ts"
Cohesion: 0.40
Nodes (3): migrate(), run, SCRIPT

### Community 203 - "media-server.test.ts"
Cohesion: 0.33
Nodes (5): deleteMediaFolder(), deleteMediaKey, deletePrefix, listObjects, slug

### Community 205 - "add-dt-structure.test.ts"
Cohesion: 0.50
Nodes (3): migrate(), run, SCRIPT

### Community 206 - "add-fleet-tracking.test.ts"
Cohesion: 0.50
Nodes (3): migrate(), run, SCRIPT

### Community 207 - "add-resp-vehicule-role.test.ts"
Cohesion: 0.50
Nodes (3): migrate(), run, SCRIPT

## Knowledge Gaps
- **5 isolated node(s):** `RFC-5987`, `RFC-2426`, `RFC-5987`, `{ GET, POST }`, `{ handlers, signIn, signOut }`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2304 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `auth` connect `auth` to `Uniforms Catalog & Loans`, `isAdminOrAbove`, `ref_next`, `reservations/[id]/route.ts`, `ul-scoping.test.ts`, `Login & Env`, `integration/setup.ts`, `requireFleetManager`, `unauthorizedResponse`, `dt/[id]/route.ts`, `isInactive`, `User & License Test Seeds`, `Fleet Attachments`, `Vehicle Connection Tests`, `integration/fleet-tracking-tasks.test.ts`, `log.ts`, `Check-in Tests`, `media-binding.test.ts`, `vehicle-documents.test.ts`, `ref_vitest`, `contacts/[id]/route.ts`, `expenses.test.ts`, `Mission Report Tests`, `[id]/checkin/route.ts`, `process/route.ts`, `api/expenses/route.ts`, `db`, `integration/fleet-tracking-controls.test.ts`, `Media Refs & File Route`, `Checkout & Push Tests`, `QR Stock Tests`, `Root Layout & Banners`, `dt-driver-followups.test.ts`, `License Lifecycle Tests`, `push-subscriptions.test.ts`, `tokens.ts`, `Vehicle Brand Connection`, `auth.ts`, `inventory-stock-duplicate.test.ts`, `Demo Refresh`, `Mission Access & Incident Alerts`, `Expense Workflow Roles`, `vehicle-photo.test.ts`, `ref_path`, `MCP Server Tools (2)`, `integration/fleet-tracking-dossiers.test.ts`, `maintenanceEventById.test.ts`, `unauthorizedResponse`, `api/vehicles/route.ts`, `Fleet Task Attachment Tests`, `receipt-keys.ts`, `Referentiel Tests`, `UL QR Token Tests`, `reservations/route.ts`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `RFC-5987`, `RFC-2426`, `RFC-5987` to the rest of the system?**
  _5 weakly-connected nodes found - possible missing edges._
- **Should `Uniforms Catalog & Loans` be split into smaller, more focused modules?**
  _Cohesion score 0.03222468588322247 - nodes in this community are weakly interconnected._
- **Why does `getErrorMessage()` connect `Uniforms Catalog & Loans` to `auth`, `ref_next`, `appointments/route.ts`, `Daily Alerts Detection`, `Fleet Tracking API Routes`, `requireFleetManager`, `unauthorizedResponse`, `isInactive`, `Fleet Attachments`, `integration/fleet-tracking-tasks.test.ts`, `log.ts`, `contacts.ts`, `contacts/[id]/route.ts`, `process/route.ts`, `Media Refs & File Route`, `Checkout & Push Tests`, `Web Push Client`, `incident-alert.ts`, `Vehicle Brand Connection`, `Demo Refresh`, `Mission Access & Incident Alerts`, `media-server.test.ts`, `attachmentRoutes.ts`, `Renault Connect Client`, `unauthorizedResponse`, `vehicle-connection.ts`, `reservations/route.ts`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `auth` be split into smaller, more focused modules?**
  _Cohesion score 0.05927405927405927 - nodes in this community are weakly interconnected._
- **Why does `db` connect `ref_next` to `isAdminOrAbove`, `auth`, `reservations/[id]/route.ts`, `Uniforms Catalog & Loans`, `appointments/route.ts`, `Daily Alerts Detection`, `Fleet Tracking API Routes`, `unauthorizedResponse`, `dt/[id]/route.ts`, `isInactive`, `log.ts`, `Expense Stats PDF`, `Check-in Tests`, `contacts.ts`, `[id]/checkin/route.ts`, `process/route.ts`, `api/expenses/route.ts`, `Expense PDF Signature Layout`, `Media Refs & File Route`, `Checkout & Push Tests`, `dossiers.ts`, `Expense PDF Sealing`, `tokens.ts`, `Uniforms History Cursor`, `Vehicle Brand Connection`, `auth.ts`, `Mission Access & Incident Alerts`, `Expense Workflow Roles`, `attachmentRoutes.ts`, `Mission Report Updates`, `Renault Connect Client`, `Expense Sealing Chain Tests`, `unauthorizedResponse`, `Mission Report Creation`, `api/vehicles/route.ts`, `photos/page.tsx`, `vehicle-connection.ts`, `reservations/route.ts`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `ref_next` be split into smaller, more focused modules?**
  _Cohesion score 0.05517241379310345 - nodes in this community are weakly interconnected._