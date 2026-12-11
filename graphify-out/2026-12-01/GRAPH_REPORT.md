# Graph Report - CRF-Fleet-management  (2026-11-29)

## Corpus Check
- 977 files · ~705,671 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 54 file(s) not represented in the graph (top: .css 54)

## Summary
- 5909 nodes · 17997 edges · 203 communities (198 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 289 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `22f4909b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Uniforms Catalog & Loans
- auth
- Auth & DB Core
- Vehicle Detail Types & Header
- ul-scoping.test.ts
- Inventory Page & Modals
- DossiersTab.tsx
- Daily Alerts Detection
- Fleet Tracking API Routes
- Integration Test Setup
- DT Vehicle Filters
- Fleet Tasks Store
- Image Compression & Photos
- unauthorizedResponse
- Reservation Eligibility
- isInactive
- User & License Test Seeds
- Fleet Attachments
- Vehicle QR Page
- R2 Storage Client
- Fleet Controls
- tasks.ts
- Fleet Tracking Panel Tabs
- daily-mileage-check/route.ts
- Check-in Tests
- Admin User-UL Management
- ContactsTab.tsx
- Maintenance Events Tests
- Vehicles List Page
- ref_react
- vehicleBorrowEligibility.ts
- Mission Report Tests
- integration/fleet-tracking-contacts.test.ts
- PdfReader.tsx
- ChecklistItems.tsx
- Mileage Anomaly & Check-in
- unit/fleet-tracking-tasks.test.ts
- expense-budgets.test.ts
- Expense PDF Signature Layout
- Mission Wizard Steps
- Maintenance Utilities
- integration/fleet-tracking-controls.test.ts
- QR Stock Page
- Dashboard Quick Return
- Media Refs & File Route
- Document Scanner Camera
- Checkout & Push Tests
- overview.ts
- QR Stock Tests
- add-fleet-tracking.test.ts
- Mission Wizard & Drafts
- Fleet Dossiers & Tasks UI (3)
- Expense PDF Sealing
- Root Layout & Banners
- License Lifecycle Tests
- Quad Tracker
- MCP Tokens Admin UI
- Inventory Stock Tests
- MCP Tokens
- uniforms/page.tsx
- Fleet Tracking Schema
- Document Detection
- MCP Server Tools
- Web Push Client
- Uniform Management UI
- missions/[id]/page.tsx
- ULQRCodeModal
- Uniforms History Cursor
- Demo DB Cloning
- Vehicle Brand Connection
- Bug Report Logger
- DeleteMaintenanceEventModal.tsx
- themes/[key]/route.ts
- ref_vitest
- Demo Refresh
- Mission Access & Incident Alerts
- Quad Scoring
- media/r2-relocation.ts
- Expense Workflow Roles
- api/trips/route.ts
- Vehicle Photo Tests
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
- audit-routes-coverage.test.ts
- Incremental PDF Signing
- Stats Page & Export
- Admin ULs Tab
- MCP Server Tools (2)
- integration/fleet-tracking-dossiers.test.ts
- Incident Dossier Tests
- Users Admin Page
- Audit Log Tab
- vehicle-documents.test.ts
- MCP Server Tools (3)
- Expense Attachments
- incidents/[id]/route.ts
- Expenses Page & Table
- Seasonal Theme Context
- Inventory Adjustments
- Mission Report Creation
- Scanner PDF Output
- dtAvailability.ts
- Mission Detail & Supplies (2)
- Scanner Geometry
- Help Page & Demo Toggle
- Fleet Task Attachment Tests
- contacts.ts
- Demo Context & Fetch Interceptor
- Expense Sealing Chain Tests (2)
- expenses.test.ts
- vehicle-connection.ts
- Reservation Slot Picker
- Credentials Crypto
- Line Quads
- Mission Report PDF
- Referentiel Tests
- UL QR Token Tests
- Auth Callback Tests
- integration/fleet-tracking-overview.test.ts
- vehicleReservationEligibility.ts
- ManageUserULsModal.test.tsx
- Themes Admin Tab
- Signed Report Mode Tests
- Menu Settings Schema
- Expense Budget Stats
- VehicleFleetHistory.tsx
- Inventory Types
- Login & Env
- Banners Admin Tab
- Expense Budgets Modal
- Maintenance History Modal
- Scanner Pick-Best Tests
- process/route.ts
- contacts/[id]/route.ts
- CheckOutModal.tsx
- Fun Factor Stats
- Vehicle Calendar Tests
- Inventory CSV Import
- Vehicle Connection Tests
- missions.test.ts
- add-mission-report-edits.test.ts
- demo-status.test.ts
- Stats Charts
- Expense Stats PDF
- Fun Factor Tests
- ReferentielChatButton.tsx
- Incident PDF Document
- contacts/vcard/route.ts
- Mission Wizard Tests
- QuickBorrowSection.test.tsx
- Inventory Stock Tests (2)
- Stats PDF Document
- ReferentielChatPanel.tsx
- Vehicle Photo
- inventory-adjust.test.ts
- ContactFormModal.test.tsx
- Mission Edit Page
- useFleetVehicles.ts
- Step2 Vehicle Tests
- Multi-Select Dropdown
- Calendar Day Span
- VehicleCalendar.tsx
- SignedReportAppPanel.tsx
- Incident Dossier Tests (2)
- Unit Test Setup
- PDF Content Streams
- Skeleton.tsx
- Uniform QR Modal
- QRCodeModal
- renault-lib.test.ts
- dossiers.ts
- Add Vehicle Modal Tests
- Navbar Tests
- notifications-events.test.ts
- Maintenance Status
- Referentiel FTS Query
- Dashboard Quick Return (2)
- Migration Script Tests (2)
- Mission Report PDF (2)
- Menu Settings Tests
- sw.test.ts
- Route Proxy
- Demo Banner
- Calendar View Switcher
- TasksTab.test.tsx
- Demo DB Routing
- PdfReader.test.tsx
- QRUniformsPage.test.tsx
- add-checkout-photos-and-dossier-tickets.test.ts
- DT Filters Hook Tests
- Route Proxy (2)
- add-trip-photos-skipped-in.test.ts
- NextAuth Route Handler
- Auth Exports

## God Nodes (most connected - your core abstractions)
1. `auth` - 415 edges
2. `unauthorizedResponse()` - 282 edges
3. `forbiddenResponse()` - 277 edges
4. `getErrorMessage()` - 208 edges
5. `db` - 141 edges
6. `withAudit()` - 108 edges
7. `useEscapeKey()` - 96 edges
8. `canManageVehicles` - 96 edges
9. `db` - 91 edges
10. `isSuperAdmin` - 85 edges

## Surprising Connections (you probably didn't know these)
- `renderModal()` --calls--> `EditMaintenanceEventModal()`  [EXTRACTED]
  src/__tests__/components/EditMaintenanceEventModal.test.tsx → src/components/vehicle/modals/EditMaintenanceEventModal.tsx
- `seedCredential()` --calls--> `encryptSecret()`  [EXTRACTED]
  src/__tests__/integration/cron-daily-mileage-check.test.ts → src/lib/crypto.ts
- `byVehicle()` --calls--> `GET()`  [EXTRACTED]
  src/__tests__/integration/desinf-responsables.test.ts → src/app/api/vehicles/[id]/desinf-responsables/route.ts
- `byQr()` --calls--> `GET()`  [EXTRACTED]
  src/__tests__/integration/desinf-responsables.test.ts → src/app/api/qr/[token]/desinf-responsables/route.ts
- `list()` --calls--> `GET()`  [EXTRACTED]
  src/__tests__/integration/fleet-tracking-controls.test.ts → src/app/api/fleet-tracking/controls/route.ts

## Import Cycles
- 2-file cycle: `src/lib/documentScanner/documentDetection.ts -> src/lib/documentScanner/opencv.ts -> src/lib/documentScanner/documentDetection.ts`

## Communities (203 total, 5 thin omitted)

### Community 0 - "Uniforms Catalog & Loans"
Cohesion: 0.03
Nodes (118): GET(), POST, postHandler(), POST, postHandler(), GET(), DELETE, deleteHandler() (+110 more)

### Community 1 - "auth"
Cohesion: 0.04
Nodes (102): AideLayout(), deleteHandler(), patchHandler(), bannerSchema, ensureBannerColumns(), GET(), postHandler(), GET() (+94 more)

### Community 2 - "Auth & DB Core"
Cohesion: 0.06
Nodes (62): updateBannerSchema, patchItemSchema, createBudgetSchema, maxDuration, runtime, runtime, adjustSchema, POST (+54 more)

### Community 3 - "Vehicle Detail Types & Header"
Cohesion: 0.04
Nodes (75): ActiveTripBanner(), ActiveTripBannerProps, MaintenanceBanner(), MaintenanceBannerProps, VehicleDetailPage(), VehicleDetailPageContent(), handleEndMaintenance(), showToast() (+67 more)

### Community 4 - "ul-scoping.test.ts"
Cohesion: 0.03
Nodes (76): DELETE, PATCH, DELETE, GET(), GET(), POST, POST, PATCH (+68 more)

### Community 5 - "Inventory Page & Modals"
Cohesion: 0.03
Nodes (48): InventoryPage(), InvItem, Pagination, AddItemModal(), AddItemModalProps, CATEGORY_OPTIONS, DEFAULT_FORM, CATEGORY_OPTIONS (+40 more)

### Community 6 - "DossiersTab.tsx"
Cohesion: 0.09
Nodes (29): Props, DossierModal(), Props, sameIds(), DossiersTab(), Props, STATUS_FILTERS, OverviewModal (+21 more)

### Community 7 - "Daily Alerts Detection"
Cohesion: 0.13
Nodes (36): GET(), releaseQuietly(), activeAlertKeys(), addDays(), addOneMonth(), ALERT_RETENTION_DAYS, batchKey(), BatchStage (+28 more)

### Community 8 - "Fleet Tracking API Routes"
Cohesion: 0.08
Nodes (56): Context, maxDuration, postHandler(), runtime, Context, deleteHandler(), ITEM_NOT_FOUND(), patchHandler() (+48 more)

### Community 9 - "Integration Test Setup"
Cohesion: 0.03
Nodes (47): DELETE, PATCH, PATCH, DELETE, DELETE, SCHEDULED_ALERT_DDL, SCHEDULED_ALERT_TABLE, AUDIT_LOG_DDL (+39 more)

### Community 10 - "DT Vehicle Filters"
Cohesion: 0.08
Nodes (46): DtFilterPanel(), onEndChange(), onRadioKeyDown(), onStartChange(), selectMode(), DtFilterPanelProps, MODES, PeriodError (+38 more)

### Community 11 - "Fleet Tasks Store"
Cohesion: 0.07
Nodes (58): GET(), GET(), Context, DELETE, deleteHandler(), GET(), loadOwnedTask(), maxDuration (+50 more)

### Community 12 - "Image Compression & Photos"
Cohesion: 0.05
Nodes (50): MissionPhotosModal(), fetchPhotos(), MissionPhotosModalProps, PhotoEntry, SignedReportLightbox(), SignedReportLightboxProps, SignedReportPhotoPanel(), SignedReportPhotoPanelProps (+42 more)

### Community 13 - "unauthorizedResponse"
Cohesion: 0.04
Nodes (103): postHandler(), postHandler(), adjustBatchSchema, deleteHandler(), GET(), patchHandler(), GET(), GET() (+95 more)

### Community 14 - "Reservation Eligibility"
Cohesion: 0.06
Nodes (38): patchHandler(), PUT, putHandler(), updateReservationSchema, UserCombobox(), UserComboboxProps, DesinfPreCheckinModal(), DesinfPreCheckinModalProps (+30 more)

### Community 15 - "isInactive"
Cohesion: 0.05
Nodes (45): POST, postHandler(), reportSchema, ALLOWED_ROLES, GET(), deleteHandler(), endpointSchema, postHandler() (+37 more)

### Community 16 - "User & License Test Seeds"
Cohesion: 0.05
Nodes (51): DELETE, PATCH, POST, handler, DELETE, POST, PATCH, MAX_RESPONSE_CHARS (+43 more)

### Community 17 - "Fleet Attachments"
Cohesion: 0.07
Nodes (40): Context, DELETE, deleteHandler(), NOT_FOUND(), Context, DELETE, deleteHandler(), GET() (+32 more)

### Community 18 - "Vehicle QR Page"
Cohesion: 0.06
Nodes (32): CheckOutForm(), handleSubmit(), postCheckout(), QRVehiclePage(), QRActions(), ActiveTrip, formatDate(), QRVehicle (+24 more)

### Community 19 - "R2 Storage Client"
Cohesion: 0.13
Nodes (36): assertR2Configured(), assertUlSegment(), buildExpenseStagingKey(), buildLegacyExpensePublishedKey(), buildReferentielKey(), buildVehicleGuideKey(), buildVehiclePhotoKey(), config() (+28 more)

### Community 20 - "Fleet Controls"
Cohesion: 0.06
Nodes (66): badRequest(), createLinkedTask(), putHandler(), GET(), AppointmentModal(), AppointmentSaved, Props, ControlsTab() (+58 more)

### Community 21 - "tasks.ts"
Cohesion: 0.07
Nodes (63): AssigneePicker(), normalize(), Props, Open, Props, GROUP_LABELS, hrefOf(), ICONS (+55 more)

### Community 22 - "Fleet Tracking Panel Tabs"
Cohesion: 0.09
Nodes (36): FleetTrackingPanel(), plural(), Props, Card, CARDS, CounterKey, OverviewCounters(), plural() (+28 more)

### Community 23 - "daily-mileage-check/route.ts"
Cohesion: 0.09
Nodes (15): GET(), querySchema, GET(), runDailyChecks(), AUDITED, purgeAuditLogs(), AUDIT_LOG_TABLE, AUDIT_LOG_VIA_COLUMN_DDL (+7 more)

### Community 24 - "Check-in Tests"
Cohesion: 0.04
Nodes (49): PATCH, POST, DELETE, DELETE, adminSession, checkIn(), driverSession, makeRequest() (+41 more)

### Community 25 - "Admin User-UL Management"
Cohesion: 0.12
Nodes (17): AddUserModal(), AddUserModalProps, DeleteUserModal(), DeleteUserModalProps, ManageUserULsModalProps, UserULPermission, ULEntry, User (+9 more)

### Community 26 - "ContactsTab.tsx"
Cohesion: 0.14
Nodes (18): ContactCard(), formatDate(), Props, ContactsTab(), Editing, Props, CategoryFilter, digitsOnly() (+10 more)

### Community 27 - "Maintenance Events Tests"
Cohesion: 0.05
Nodes (25): POST, PATCH, GET(), POST, PATCH, admin, baseBody, driver (+17 more)

### Community 28 - "Vehicles List Page"
Cohesion: 0.09
Nodes (29): DT_STATUS_META, formatDtDay(), DtVehicleResults(), DtVehicleResultsProps, FleetStatsRow(), FleetStatsRowProps, FleetViewToggle(), Props (+21 more)

### Community 29 - "ref_react"
Cohesion: 0.05
Nodes (41): BatchPicker(), formatDate(), DesinfectionRecord, StockQRCodeModalProps, ULQRCodeModalProps, UniformQRCodeModalProps, AddVehicleModal(), handleSubmit() (+33 more)

### Community 30 - "vehicleBorrowEligibility.ts"
Cohesion: 0.16
Nodes (16): QuickBorrowCta(), QuickBorrowCtaProps, useBorrowEligibility(), fetchReservedByOtherIds(), AggregableReason, AGGREGATION_PRIORITY, BORROW_CTA_MESSAGES, BorrowCtaState (+8 more)

### Community 31 - "Mission Report Tests"
Cohesion: 0.06
Nodes (24): PATCH, POST, POST, ADMIN_18, ADMIN_4, asUser(), AUTHOR, basePayload (+16 more)

### Community 32 - "integration/fleet-tracking-contacts.test.ts"
Cohesion: 0.12
Nodes (13): DELETE, PATCH, GET(), POST, postHandler(), createContact(), listVisibleContacts(), ADMIN_A (+5 more)

### Community 33 - "PdfReader.tsx"
Cohesion: 0.18
Nodes (10): PdfReader(), toggleRotated(), PdfReaderProps, readRotatedPreference(), writeRotatedPreference(), ElementSize, PdfDocumentOptions, useElementSize() (+2 more)

### Community 34 - "ChecklistItems.tsx"
Cohesion: 0.13
Nodes (10): ChecklistItemsProps, ChecklistItemType, ChecklistManager(), ChecklistManagerProps, items, checkinItem, checkoutItem, defaultFetchHandler() (+2 more)

### Community 35 - "Mileage Anomaly & Check-in"
Cohesion: 0.12
Nodes (31): checkInSchema, postHandler(), maxDuration, patchHandler(), CheckInForm(), doSubmit(), handleSubmit(), isVehicleConnected() (+23 more)

### Community 36 - "unit/fleet-tracking-tasks.test.ts"
Cohesion: 0.18
Nodes (18): DossierTasks(), NextActionRow(), Props, NextActions(), Props, Item(), PriorityPanel(), Props (+10 more)

### Community 37 - "expense-budgets.test.ts"
Cohesion: 0.12
Nodes (13): DELETE, PATCH, POST, DEFAULT_EXPENSE_BUDGETS, asSession(), cadreSession(), mockedAuth, UL_17 (+5 more)

### Community 38 - "Expense PDF Signature Layout"
Cohesion: 0.08
Nodes (27): COL, ExpensePdfDocument(), ExpensePdfReportProps, ParsedSignature, styles, ExpenseNotFoundError, generateExpensePdf(), GenerateOptions (+19 more)

### Community 39 - "Mission Wizard Steps"
Cohesion: 0.07
Nodes (28): MissionFormData, ReportSignatures, SignedReportAppPanelProps, Step0Props, Step0ULSelection(), ULOption, Step1General(), Step1Props (+20 more)

### Community 40 - "Maintenance Utilities"
Cohesion: 0.14
Nodes (22): MaintenanceRecord, VehicleDetailGrid(), VehicleDetailGridProps, DetailCard(), DetailCardProps, ctColor(), diffDays(), dueLabel() (+14 more)

### Community 41 - "integration/fleet-tracking-controls.test.ts"
Cohesion: 0.14
Nodes (11): PUT, ADMIN_A, ADMIN_B, CHVL_A, list(), mockedAuth, mockedNotify, put() (+3 more)

### Community 42 - "QR Stock Page"
Cohesion: 0.08
Nodes (21): Props, CartSummary(), describe(), Props, QRStockPage(), handlePick(), pushMovement(), Props (+13 more)

### Community 43 - "Dashboard Quick Return"
Cohesion: 0.09
Nodes (26): QuickBorrowSectionProps, QuickReservationSectionProps, QuickReturnCta(), QuickReturnCtaProps, QuickReturnSectionProps, DashboardVehicle, VehiclePickerModal(), VehiclePickerModalProps (+18 more)

### Community 44 - "Media Refs & File Route"
Cohesion: 0.07
Nodes (63): updateIncidentSchema, incidentSchema, GET(), runtime, badRequest(), fieldsSchema, optionalField(), PDF_ALLOWED (+55 more)

### Community 45 - "Document Scanner Camera"
Cohesion: 0.07
Nodes (31): canvasUrl(), CORNER_LABELS, CornerAdjuster(), CornerAdjusterProps, DocumentScanner(), handleCapture(), DocumentScannerProps, MODES (+23 more)

### Community 46 - "Checkout & Push Tests"
Cohesion: 0.07
Nodes (20): deliverWebPush(), insertNotifications(), notifyUsers(), PushPayload, sendPushNotification(), truncateForPush(), uniqueRecipients(), adminSession (+12 more)

### Community 47 - "overview.ts"
Cohesion: 0.15
Nodes (22): DossierListItem(), Props, DossierSelect(), Props, useDossierOptions(), ControlRow, dossierSummary(), dossierVehicleNames() (+14 more)

### Community 48 - "QR Stock Tests"
Cohesion: 0.06
Nodes (22): DELETE, POST, POST, ADMIN_A, ADMIN_B, CHVL_A, INACTIF_A, INACTIF_ADMIN_A (+14 more)

### Community 49 - "add-fleet-tracking.test.ts"
Cohesion: 0.16
Nodes (9): migrate(), run, SCRIPT, migrate(), run, SCRIPT, migrate(), run (+1 more)

### Community 50 - "Mission Wizard & Drafts"
Cohesion: 0.11
Nodes (28): QRUnitLocale, QRUnitLocalePage(), INITIAL_FORM, initialFormFor(), MissionWizard(), breakdownTotal(), handleDiscardDraft(), handleNext() (+20 more)

### Community 51 - "Fleet Dossiers & Tasks UI (3)"
Cohesion: 0.12
Nodes (30): DossierDetail(), DossierHeader(), Props, DossierItemRow(), Props, DossierItems(), Props, withItems() (+22 more)

### Community 52 - "Expense PDF Sealing"
Cohesion: 0.14
Nodes (35): countItems(), assertRevisionCount(), assertSinglePage(), composePresidentAppearance(), loadReport(), loadSealedBase(), loadStamp(), parseRevisions() (+27 more)

### Community 53 - "Root Layout & Banners"
Cohesion: 0.05
Nodes (29): anton, creepster, inter, metadata, playfair, RootLayout(), viewport, ImpersonationBanner() (+21 more)

### Community 54 - "License Lifecycle Tests"
Cohesion: 0.07
Nodes (23): DELETE, PATCH, PATCH, PUT, POST, CLEARED, GRACE_TODAY, json() (+15 more)

### Community 55 - "Quad Tracker"
Cohesion: 0.11
Nodes (24): CameraStatus, Capture, Options, useScannerCamera(), fullFrameQuad(), isStable(), Quad, STABLE_TOLERANCE (+16 more)

### Community 56 - "MCP Tokens Admin UI"
Cohesion: 0.11
Nodes (24): McpClientConfig(), noop(), McpTokenCreateForm(), McpTokenCreateFormProps, VALIDITY_OPTIONS, McpTokenReveal(), McpTokenRevealProps, McpTokensTab() (+16 more)

### Community 57 - "Inventory Stock Tests"
Cohesion: 0.06
Nodes (16): DELETE, POST, GET(), PATCH, CalendarTrip, mockedAuth, adminSession, mockedAuth (+8 more)

### Community 58 - "MCP Tokens"
Cohesion: 0.12
Nodes (26): createSchema, NO_STORE, createMcpToken(), DEFAULT_MCP_TOKEN_VALIDITY_DAYS, generateRawToken(), getMcpToken(), hashToken(), isWellFormedToken() (+18 more)

### Community 59 - "uniforms/page.tsx"
Cohesion: 0.08
Nodes (36): QRUniformsPage(), UniformsPage(), formatDateTime(), notifyUniformsChanged(), UNIFORMS_CHANGED_EVENT, LaundryList(), markWashed(), Props (+28 more)

### Community 60 - "Fleet Tracking Schema"
Cohesion: 0.06
Nodes (31): FLEET_ATTACHMENT_DDL, FLEET_ATTACHMENT_TABLE, FLEET_CONTACT_DDL, FLEET_CONTACT_INDEXES, FLEET_CONTACT_TABLE, FLEET_CONTROL_APPOINTMENT_DDL, FLEET_CONTROL_APPOINTMENT_TABLE, FLEET_CONTROL_INDEXES (+23 more)

### Community 61 - "Document Detection"
Cohesion: 0.13
Nodes (25): cannyThresholds(), centroid(), clamp(), classSeparation(), EXACT_EPSILONS, findDocumentQuad(), insideConvex(), isStrongNested() (+17 more)

### Community 62 - "MCP Server Tools"
Cohesion: 0.12
Nodes (23): authExtra(), McpAuthExtra, mcpHandler, unauthenticated, verifyToken(), normalizeApiPath(), McpPrincipal, apiRequest() (+15 more)

### Community 63 - "Web Push Client"
Cohesion: 0.13
Nodes (29): failureMessage(), isSnoozed(), optOutKey(), PushContext, PushContextValue, PushProvider(), PushStatus, readStorage() (+21 more)

### Community 64 - "Uniform Management UI"
Cohesion: 0.13
Nodes (22): sendJson(), Props, Props, UniformItemEditor(), handleAddSize(), handleArchive(), handleRename(), run() (+14 more)

### Community 65 - "missions/[id]/page.tsx"
Cohesion: 0.07
Nodes (29): boolLabel(), DetailTab, InterventionCard(), MissionDetail, MissionDetailPage(), SIGNED_REPORT_MODE_LABELS, SupplyEntry, DATE_TIME (+21 more)

### Community 66 - "ULQRCodeModal"
Cohesion: 0.32
Nodes (4): ULQRCodeModal(), defaultFetchHandler(), getUrl(), renderModal()

### Community 67 - "Uniforms History Cursor"
Cohesion: 0.10
Nodes (21): HISTORY_PAGE_SIZE, UL_LOANS_LIMIT, Cursor, decodeCursor(), encodeCursor(), HISTORY_TYPES, HistoryEvent, HistoryEventType (+13 more)

### Community 68 - "Demo DB Cloning"
Cohesion: 0.13
Nodes (20): cloneDatabase(), CloneOptions, CloneSummary, DEMO_META_TABLE, DEMO_SCHEMA_ONLY_TABLES, demoStateStatement(), dependencyOrder(), foreignKeyTargets() (+12 more)

### Community 69 - "Vehicle Brand Connection"
Cohesion: 0.11
Nodes (25): authorize(), ConnectInput, ConnectSchema, connectVehicle(), CredentialResolution, CryptoConfigError, deleteHandler(), Guard (+17 more)

### Community 70 - "Bug Report Logger"
Cohesion: 0.16
Nodes (19): BugReportButton(), handleOpen(), BugReportModal(), BugReportModalProps, ConsoleLogEntry, consoleLogs, getConsoleLogs(), getNetworkLogs() (+11 more)

### Community 71 - "DeleteMaintenanceEventModal.tsx"
Cohesion: 0.38
Nodes (4): DeleteMaintenanceEventModal(), DeleteMaintenanceEventModalProps, baseEvent, renderModal()

### Community 72 - "themes/[key]/route.ts"
Cohesion: 0.11
Nodes (25): dayString, PUT, putHandler(), putSchema, RouteContext, GET(), GET(), DELETE (+17 more)

### Community 73 - "ref_vitest"
Cohesion: 0.07
Nodes (12): POST, POST, POST, MissingR2BucketError, requireExplicitR2Bucket(), mockedAuth, ADMIN, mockedAuth (+4 more)

### Community 74 - "Demo Refresh"
Cohesion: 0.09
Nodes (16): maxDuration, maxDuration, POST, demoDb, DEMO_REFRESH_LOCK_TABLE, acquireLock(), cloneAndPurge(), DEMO_REFRESH_LEASE_MS (+8 more)

### Community 75 - "Mission Access & Incident Alerts"
Cohesion: 0.13
Nodes (29): GET(), patchHandler(), RouteContext, canAccessFolder(), canAccessMediaKey(), canAccessSignedReport(), canReadAnyMissionReport(), FolderOwner (+21 more)

### Community 76 - "Quad Scoring"
Cohesion: 0.11
Nodes (23): distance(), Point, Segment, angleAt(), angleFactor(), clamp01(), MIN_CONTRAST, MIN_CONTRAST_WELL_SUPPORTED (+15 more)

### Community 77 - "media/r2-relocation.ts"
Cohesion: 0.07
Nodes (39): cleanup(), deleteLegacyLeftovers(), isReferenced(), KeyMove, KIND_LABELS, legacyKeyOf(), planMoves(), readOrphanGuides() (+31 more)

### Community 78 - "Expense Workflow Roles"
Cohesion: 0.10
Nodes (35): checkSigningRights(), DELETE, maxDuration, notifyRequester(), PATCH, patchHandler(), runtime, sealFailure() (+27 more)

### Community 79 - "api/trips/route.ts"
Cohesion: 0.08
Nodes (40): GET(), canBorrow(), checkOutSchema, postHandler(), postHandler(), missionLeadNameSchema, missionTypeSchema, applyCheckoutCorrection() (+32 more)

### Community 80 - "Vehicle Photo Tests"
Cohesion: 0.11
Nodes (19): DELETE, POST, ADMIN, ADMIN_OTHER_UL, arrange(), asSession(), bucket, DT_OTHER_UL (+11 more)

### Community 81 - "Navbar.tsx"
Cohesion: 0.08
Nodes (37): MissionsPage(), MENU_CONFIGS, MenuConfig, MenusTab(), VISIBILITY_OPTIONS, buildActiveSteps(), closeBurgerMenu(), GuidedTour() (+29 more)

### Community 82 - "Notification Bell"
Cohesion: 0.08
Nodes (25): NotificationBell(), NotificationBellContent(), subscribeToViewport(), useIsMobile(), usePush(), AppNotification, Loaded, useNotifications() (+17 more)

### Community 83 - "attachmentRoutes.ts"
Cohesion: 0.10
Nodes (30): Context, maxDuration, postHandler(), runtime, handleAttachmentUpload(), ATTACHMENT_INVALID_ERROR, ATTACHMENT_OWNER_TYPES, ATTACHMENT_TOO_LARGE_ERROR (+22 more)

### Community 84 - "Vehicle Calendar Views"
Cohesion: 0.30
Nodes (11): CalendarDayView(), CalendarDayViewProps, CalendarEventCard(), CalendarEventCardProps, CalendarWeekView(), CalendarWeekViewProps, SHORT_DAYS, CalendarDay (+3 more)

### Community 85 - "Demo Read-Only Guard"
Cohesion: 0.17
Nodes (24): resolveClient(), DEMO_EXTERNAL_WRITE_ROUTES, DEMO_READ_ONLY_ERROR, DEMO_REQUEST_HEADER, EXEMPT_API_PATHS, EXEMPT_API_PREFIXES, isApiPath(), isDemoBlockedRequest() (+16 more)

### Community 86 - "Expense R2 Relocation"
Cohesion: 0.15
Nodes (12): isRecord(), parseRevisions(), relocatedRevisionKey(), relocateReport(), RelocationDeps, RelocationMove, RelocationOptions, RelocationResult (+4 more)

### Community 87 - "Mission Report Updates"
Cohesion: 0.13
Nodes (23): accidentDetailsToStore(), diffMissionReport(), diffQuantities(), DPS_KEYS, dpsFieldsForUpdate(), DpsKey, Executor, isDpsOrPaps() (+15 more)

### Community 88 - "Scanner Detection Tests"
Cohesion: 0.13
Nodes (20): backgroundLevel(), backgroundRgba(), clutteredWood(), DARK_DESK, Decorator, DIAGONAL, fadeTopEdge(), fillRect() (+12 more)

### Community 89 - "Renault Connect Client"
Cohesion: 0.21
Nodes (12): authenticateBrand(), BrandSession, BrandTransientError, ConnectionContext, fetchRenaultVehicleData(), isFresh(), postJson(), readCachedSession() (+4 more)

### Community 90 - "Calendar Events"
Cohesion: 0.16
Nodes (20): CALENDAR_VIEW_STORAGE_KEY, useCalendarView(), CalendarData, calendarRangeLabel(), CalendarReservation, CalendarTrip, CalendarVehicle, dedupeById() (+12 more)

### Community 91 - "Expense Sealing Chain Tests"
Cohesion: 0.13
Nodes (14): ConcurrentTransitionError, PersistOptions, persistSealed(), PersistSealError, appendRevision(), CURRENT_WORKFLOW_VERSION, SealResult, LEGACY_SIGNATURE_FIELDS (+6 more)

### Community 92 - "audit-routes-coverage.test.ts"
Cohesion: 0.29
Nodes (5): API_DIR, EXEMPT, MUTATING, routeFiles(), routes

### Community 93 - "Incremental PDF Signing"
Cohesion: 0.16
Nodes (19): addPlaceholderToField(), assertIncrementalAppend(), buildAppearance(), buildXrefTable(), IncrementalUpdateError, IndirectObject, lastRevisionOf(), outerDict() (+11 more)

### Community 94 - "Stats Page & Export"
Cohesion: 0.13
Nodes (15): diffDays(), DriverOption, getDefaultDates(), StatsPage(), extractFilename(), handleExportCSV(), handleExportPDF(), VehicleOption (+7 more)

### Community 95 - "Admin ULs Tab"
Cohesion: 0.11
Nodes (12): PhoneNum, UL, ULsTab(), fetchULs(), handleDelete(), handleStampUpload(), handleSubmit(), showToast() (+4 more)

### Community 96 - "MCP Server Tools (2)"
Cohesion: 0.14
Nodes (18): MCP_ASSERTION_HEADER, MCP_ASSERTION_TTL_SECONDS, McpAssertionClaims, McpAssertionPayload, McpReadOnlyError, secret(), sign(), signMcpAssertion() (+10 more)

### Community 97 - "integration/fleet-tracking-dossiers.test.ts"
Cohesion: 0.11
Nodes (19): DELETE, PATCH, POST, POST, PATCH, Context, GET(), getVehicleHistory() (+11 more)

### Community 98 - "Incident Dossier Tests"
Cohesion: 0.10
Nodes (10): POST, POST, DELETE, adminSession, afterTasks, mockedAuth, checkout(), getDrivers() (+2 more)

### Community 99 - "Users Admin Page"
Cohesion: 0.12
Nodes (13): AdminPage(), AdminPageContent(), impersonateUser(), showToast(), validatePapers(), canSeeTab(), isTabId(), TAB_IDS (+5 more)

### Community 100 - "Audit Log Tab"
Cohesion: 0.15
Nodes (15): AuditLogEntry, AuditLogTab(), AuditLogTabProps, formatDate(), mcpTokenName(), resourceLabel(), summary(), AUDIT_PAGE_SIZE (+7 more)

### Community 101 - "vehicle-documents.test.ts"
Cohesion: 0.05
Nodes (41): maxDuration, POST, postHandler(), runtime, Phase, ProcessResponse, putWithProgress(), ReferentielStatus (+33 more)

### Community 102 - "MCP Server Tools (3)"
Cohesion: 0.19
Nodes (17): buildCatalog(), CATALOG_FILE, exportedMethods(), renderCatalogSource(), routeFiles(), urlPath(), MCP_API_CATALOG, CatalogRoute (+9 more)

### Community 103 - "Expense Attachments"
Cohesion: 0.18
Nodes (11): appendJustificatifs(), AttachmentError, collectGarbage(), compressJustificatifImage(), FT_NAME, JustificatifFile, SIG_NAME, stripForeignSignatures() (+3 more)

### Community 104 - "incidents/[id]/route.ts"
Cohesion: 0.19
Nodes (16): GET(), deleteHandler(), GET(), patchHandler(), postHandler(), GET(), canRevealIncidentAuthor(), canViewIncident() (+8 more)

### Community 105 - "Expenses Page & Table"
Cohesion: 0.13
Nodes (24): ExpenseDetailSidebar(), ExpenseDetailSidebarProps, ExpensesFilters(), ExpensesFiltersProps, ExpensesHeader(), ExpensesHeaderProps, ExpensesTable(), ExpensesTableProps (+16 more)

### Community 106 - "Seasonal Theme Context"
Cohesion: 0.15
Nodes (14): FALLBACK, SeasonalThemeToggle(), THEME_ICONS, ActiveTheme, readHidden(), SeasonalThemeContext, SeasonalThemeContextValue, SeasonalThemeProvider() (+6 more)

### Community 107 - "Inventory Adjustments"
Cohesion: 0.14
Nodes (13): compareFefo(), FEFO_ORDER_BY, ItemBatchState, planStockMovement(), PlanStockMovementResult, RESYNC_ITEM_QUANTITY_SQL, runStatements(), SqlExecutor (+5 more)

### Community 108 - "Mission Report Creation"
Cohesion: 0.11
Nodes (21): CreateMissionReportInput, dpsFieldsToStore(), effectiveSignedReportMode(), hasDuplicateCategory(), InsertMissionReportResult, interventionModeEntrySchema, interventionNatureEntrySchema, isDpsOrPaps() (+13 more)

### Community 109 - "Scanner PDF Output"
Cohesion: 0.18
Nodes (14): buildPdf(), COMPRESSION_STEPS, encodeCanvasToJpeg(), EncodedPage, MAX_SCAN_BYTES, MAX_SCAN_PAGES, PageEncoder, pagesToPdfFile() (+6 more)

### Community 110 - "dtAvailability.ts"
Cohesion: 0.13
Nodes (18): attachDtAvailability(), computeVehicleAvailability(), DT_AVAILABILITY_STATUSES, DT_MAX_WINDOW_DAYS, DtMaintenance, DtOpenTrip, DtReservation, DtWindow (+10 more)

### Community 111 - "Mission Detail & Supplies (2)"
Cohesion: 0.12
Nodes (18): AttachmentTag(), hasIncidents(), MissionReport, MissionsTable(), MissionsTableProps, Scope, STEP3_CATEGORIES, Step3Props (+10 more)

### Community 112 - "Scanner Geometry"
Cohesion: 0.19
Nodes (15): validQuad(), blendQuads(), cross(), dot(), estimateAspectRatio(), isConvexQuad(), MAX_OUTPUT_DIMENSION, orderCorners() (+7 more)

### Community 113 - "Help Page & Demo Toggle"
Cohesion: 0.15
Nodes (9): AidePage(), PhoneNum, UL, DemoRefreshButton(), RefreshResponse, successMessage(), useDemoMode(), demo (+1 more)

### Community 114 - "Fleet Task Attachment Tests"
Cohesion: 0.12
Nodes (16): DELETE, POST, ADMIN_A, ADMIN_B, bucket, CHVL_A, EXE, mockedAuth (+8 more)

### Community 115 - "contacts.ts"
Cohesion: 0.18
Nodes (15): RFC-2426, Props, Props, CONTACTS_URL, CONTACT_CATEGORY_LABELS, contactFields, ContactPhone, emptyToNull() (+7 more)

### Community 116 - "Demo Context & Fetch Interceptor"
Cohesion: 0.19
Nodes (15): DemoContext, DemoContextType, DemoProvider(), DemoStatus, purgeLegacyDemoDb(), readDemoStatus(), setDemoCookie(), pathnameOf() (+7 more)

### Community 117 - "Expense Sealing Chain Tests (2)"
Cohesion: 0.16
Nodes (9): allMatches(), countPages(), derLength(), extractSignatures(), readPdfString(), realPageCount(), SignatureInfo, VerifyReport (+1 more)

### Community 118 - "expenses.test.ts"
Cohesion: 0.08
Nodes (23): postHandler(), POST, isStagingIdSignedFor(), issueStagingId(), normalizeReceiptKeys(), parseStoredReceiptKeys(), receiptKeysError(), secret() (+15 more)

### Community 119 - "vehicle-connection.ts"
Cohesion: 0.23
Nodes (11): GET(), BrandAuthError, ACTIVE_STATUSES, FetchOptions, getRenaultVehicleData(), markCredentialConnected(), markCredentialError(), resolveVehicleConnection() (+3 more)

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
Cohesion: 0.19
Nodes (17): CELLS, decodePngDataUrl(), drawCell(), DrawContext, drawParagraph(), drawSignature(), fillMissionReportPdf(), fitLine() (+9 more)

### Community 124 - "Referentiel Tests"
Cohesion: 0.16
Nodes (14): POST, POST, ADMIN, asSession(), attempts, extraction, head, importReferentiel() (+6 more)

### Community 125 - "UL QR Token Tests"
Cohesion: 0.12
Nodes (10): DELETE, POST, ADMIN, CHVL, mockedAuth, ADMIN, CADRE, CHVL (+2 more)

### Community 126 - "Auth Callback Tests"
Cohesion: 0.14
Nodes (12): authCallbacks, computeSessionRoles(), parseRolesCsv(), resolveSessionRoles(), SessionRolesExecutor, UserUlRoleRow, JwtArgs, mockExecute (+4 more)

### Community 127 - "integration/fleet-tracking-overview.test.ts"
Cohesion: 0.16
Nodes (10): GET(), listDossiers(), loadUlOverview(), dossierHasVehicleSql(), listTasks(), ADMIN_B, CHVL_A, mockedAuth (+2 more)

### Community 128 - "vehicleReservationEligibility.ts"
Cohesion: 0.22
Nodes (12): QuickReservationCta(), QuickReservationCtaProps, useReservationEligibility(), AggregableReason, AGGREGATION_PRIORITY, getReservationCtaState(), getReservationEligibility(), RESERVATION_CTA_MESSAGES (+4 more)

### Community 129 - "ManageUserULsModal.test.tsx"
Cohesion: 0.13
Nodes (8): ManageUserULsModal(), toggleRoleInRow(), updateRow(), ROLE_DESCRIPTIONS, RoleLegend(), mockUseSession, targetUser, uls

### Community 130 - "Themes Admin Tab"
Cohesion: 0.15
Nodes (9): Draft, scopeSummary(), STATUS_LABELS, ThemeConfig, ThemesTab(), toDraft(), ULOption, THEME (+1 more)

### Community 131 - "Signed Report Mode Tests"
Cohesion: 0.13
Nodes (12): ADMIN, APP_REPORT, appPayload, base, dpsFields, GUEST, mockedAuth, mockedPut (+4 more)

### Community 132 - "Menu Settings Schema"
Cohesion: 0.43
Nodes (4): CHECK_VALUES, menuSettingNeedsRebuild(), menuSettingTableDdl(), rebuildMenuSettingTable()

### Community 133 - "Expense Budget Stats"
Cohesion: 0.25
Nodes (8): COLORS, ExpenseStatsBudgetBlock(), ExpenseStatsBudgetBlockProps, ExpenseStatsSection(), ExpenseStatsSectionProps, ExpenseStatsDataResult, byBudget, mockData

### Community 134 - "VehicleFleetHistory.tsx"
Cohesion: 0.18
Nodes (13): useVehicleFleetHistory(), VehicleFleetHistory, Filter, Props, VehicleFleetHistory(), VehicleFleetHistoryContent(), dossierDeepLink(), isHistoryEntryActive() (+5 more)

### Community 135 - "Inventory Types"
Cohesion: 0.14
Nodes (14): InvBagTemplate, InvBagTemplateDetail, InvBagTemplateEntry, InventoryItem, InventoryKPIs, InventoryLot, InventoryTransferPayload, InvGroupe (+6 more)

### Community 136 - "Login & Env"
Cohesion: 0.20
Nodes (8): DEV_ROLES, LoginPage(), resolveCallbackUrl(), isDev, isPreview, isProd, PREVIEW_ACCOUNTS, PreviewAccountKey

### Community 137 - "Banners Admin Tab"
Cohesion: 0.17
Nodes (8): Banner, BannersTab(), fetchBanners(), handleSubmit(), UL, baseBanner, defaultFetchHandler(), getUrl()

### Community 138 - "Expense Budgets Modal"
Cohesion: 0.19
Nodes (11): Budget, ExpenseBudgetsModal(), handleArchive(), handleCreate(), handleRename(), readError(), ExpenseBudgetsModalProps, BUDGETS (+3 more)

### Community 139 - "Maintenance History Modal"
Cohesion: 0.12
Nodes (11): PaginationProps, defaultForm, formatDate(), MaintenanceHistoryModal(), MaintenanceHistoryModalProps, TYPE_LABELS, defaultFetchHandler(), getUrl() (+3 more)

### Community 140 - "Scanner Pick-Best Tests"
Cohesion: 0.14
Nodes (8): Scored, isPlausible(), QuadScore, BELOW_HEADER, MAT, SHEET, fillRect(), strokeRect()

### Community 141 - "process/route.ts"
Cohesion: 0.08
Nodes (32): activate(), deleteObjectQuietly(), markFailed(), maxDuration, postHandler(), processSchema, r2Source(), readTitles() (+24 more)

### Community 142 - "contacts/[id]/route.ts"
Cohesion: 0.27
Nodes (13): Context, deleteHandler(), NOT_FOUND(), NOT_OWNER(), patchHandler(), CONTACT_CATEGORIES, CreateContactInput, parsePhones() (+5 more)

### Community 143 - "CheckOutModal.tsx"
Cohesion: 0.08
Nodes (27): DataCorrectionFields(), DataCorrectionFieldsProps, FuelBar(), FuelBarProps, getFuelColor(), LABELS, TICK_POSITIONS, CheckOutModal() (+19 more)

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

### Community 148 - "missions.test.ts"
Cohesion: 0.14
Nodes (7): adminSession, cadreSession, chvlSession, ciRpapsSession, guestSession, mockedAuth, validPayload

### Community 149 - "add-mission-report-edits.test.ts"
Cohesion: 0.18
Nodes (7): THEME_KEYS, migrate(), run, SCRIPT, ASSET_DIRS, parseRules(), Rule

### Community 150 - "demo-status.test.ts"
Cohesion: 0.22
Nodes (10): dynamic, GET(), readState(), DemoState, readDemoState(), resetDemoClientForTests(), availability(), dir (+2 more)

### Community 151 - "Stats Charts"
Cohesion: 0.19
Nodes (11): ChartsSection, ChartsSection(), ChartsSectionProps, getFirstName(), PIE_COLORS, DriverBreakdown(), DriverBreakdownProps, KPICardsProps (+3 more)

### Community 152 - "Expense Stats PDF"
Cohesion: 0.16
Nodes (14): generateExpensePdf(), ExpenseStatsPdfDocument(), ExpenseStatsPdfProps, formatDateFr(), styles, aggregateByBudget(), BUDGET_LABEL_NA, BUDGET_LABEL_UNKNOWN (+6 more)

### Community 153 - "Fun Factor Tests"
Cohesion: 0.21
Nodes (10): computeDominanceItems(), DominanceItem, DriverEntry, getFirstName(), getMessage(), pickByHash(), TIER_65, TIER_75 (+2 more)

### Community 154 - "ReferentielChatButton.tsx"
Cohesion: 0.21
Nodes (6): ReferentielChatButton(), ReferentielChatPanel(), json(), mockFetch(), mockUseSession, SEARCH_RESULTS

### Community 155 - "Incident PDF Document"
Cohesion: 0.17
Nodes (13): generateIncidentPdf(), AccidentDetails, Actions, Context, Damages, FlashDetails, IncidentPdfDocument(), IncidentReport (+5 more)

### Community 156 - "contacts/vcard/route.ts"
Cohesion: 0.27
Nodes (8): GET(), buildContactsVCard(), contactsVCardFileName(), contactToVCard(), createContactSchema, escapeVCardText(), updateContactSchema, getUlName()

### Community 157 - "Mission Wizard Tests"
Cohesion: 0.27
Nodes (9): chooseAttachment(), fillStep1(), getUrl(), goToLastStep(), goToSignedReportStep(), mockedUpload, mockFetch(), mockPush (+1 more)

### Community 158 - "QuickBorrowSection.test.tsx"
Cohesion: 0.24
Nodes (9): CalendarReservation, ctaButton(), makeVehicle(), mockCheckOutSuccess, mockFetch, NEVER, renderSection(), routeFetch() (+1 more)

### Community 159 - "Inventory Stock Tests (2)"
Cohesion: 0.20
Nodes (3): POST, ADMIN, mockedAuth

### Community 160 - "Stats PDF Document"
Cohesion: 0.33
Nodes (9): fmtDate(), fmtDateShort(), Footer(), SectionTitle(), StatsPdfDocument(), StatsPdfProps, styles, TableHeaderRow() (+1 more)

### Community 161 - "ReferentielChatPanel.tsx"
Cohesion: 0.22
Nodes (7): Exchange, ReaderTarget, REFERENTIEL_DISCLAIMER, ReferentielChatPanelProps, SearchResult, HighlightSegment, splitHighlight()

### Community 162 - "Vehicle Photo"
Cohesion: 0.24
Nodes (9): contentTypeOfBody(), hasAcceptedPhotoSignature(), isWebp(), MAX_PHOTO_SIZE, PHOTO_ACCEPT, PHOTO_INVALID_ERROR, PHOTO_TOO_LARGE_ERROR, startsWith() (+1 more)

### Community 163 - "inventory-adjust.test.ts"
Cohesion: 0.20
Nodes (3): ADMIN, CHVL, mockedAuth

### Community 164 - "ContactFormModal.test.tsx"
Cohesion: 0.29
Nodes (4): ContactFormModal(), PhoneFields(), CONTACT, setup()

### Community 165 - "Mission Edit Page"
Cohesion: 0.17
Nodes (7): EditMissionPage(), LOAD_ERRORS, LoadError, ReportForEditPage, MissionReportForEdit, reportToWizardState(), mockUseSession

### Community 166 - "useFleetVehicles.ts"
Cohesion: 0.38
Nodes (3): DtFetchWindow, useFleetVehicles(), fetchMock

### Community 167 - "Step2 Vehicle Tests"
Cohesion: 0.13
Nodes (12): MissionWizardProps, CrewEndpoints, DEFAULT_CREW_ENDPOINTS, Driver, Step2Props, Step2Vehicle(), StoredCrewOption, Vehicle (+4 more)

### Community 168 - "Multi-Select Dropdown"
Cohesion: 0.25
Nodes (4): MultiSelectDropdown(), Option, Props, options

### Community 169 - "Calendar Day Span"
Cohesion: 0.39
Nodes (4): formatHour(), getDaySpanLabel(), isSameLocalDay(), overlapsDay()

### Community 170 - "VehicleCalendar.tsx"
Cohesion: 0.15
Nodes (14): EditMaintenanceEventModal(), EditMaintenanceEventModalProps, pad(), splitLocal(), DAY_NAMES, MaintenanceEvent, PERIOD_LABEL, PERIOD_WORD (+6 more)

### Community 171 - "SignedReportAppPanel.tsx"
Cohesion: 0.11
Nodes (19): ElectronicSignatureModal(), ElectronicSignatureModalProps, ENCRE, SignatureData, BudgetOption, ExpenseForm(), ExpenseFormProps, ExpenseItem (+11 more)

### Community 172 - "Incident Dossier Tests (2)"
Cohesion: 0.29
Nodes (8): POST, declare(), dossiers(), DRIVER, json(), mockedAuth, newDossier(), RESP

### Community 173 - "Unit Test Setup"
Cohesion: 0.33
Nodes (4): db, seedTrip(), seedUser(), seedVehicle()

### Community 174 - "PDF Content Streams"
Cohesion: 0.36
Nodes (6): appliquer(), composer(), contentStreams(), filledRect(), IDENTITE, Matrice

### Community 175 - "Skeleton.tsx"
Cohesion: 0.52
Nodes (4): Skeleton(), SkeletonProps, VehicleCardSkeleton(), VehicleDetailSkeleton()

### Community 176 - "Uniform QR Modal"
Cohesion: 0.32
Nodes (4): UniformQRCodeModal(), defaultFetchHandler(), getUrl(), renderModal()

### Community 177 - "QRCodeModal"
Cohesion: 0.33
Nodes (3): QRCodeModal(), defaultFetchHandler(), getUrl()

### Community 178 - "renault-lib.test.ts"
Cohesion: 0.33
Nodes (5): __clearSessionCache(), jsonResponse(), mockFullAuthFlow(), seedConnection(), seedCredential()

### Community 179 - "dossiers.ts"
Cohesion: 0.07
Nodes (34): ACTIVE_STATUSES, DossierStatusControl(), Props, CLOSE_REASON_LABELS, CLOSE_REASONS, createDossierSchema, createItemSchema, DOSSIER_SOURCE_TYPES (+26 more)

### Community 180 - "Add Vehicle Modal Tests"
Cohesion: 0.36
Nodes (6): choosePhoto(), defaultFetchHandler(), fieldInput(), fieldSelect(), fillRequiredFields(), getUrl()

### Community 181 - "Navbar Tests"
Cohesion: 0.25
Nodes (7): mockDetachDevice, mockGetVisibility, mockSeasonal, mockSignOut, mockSwitchUL, mockUL, Visibility

### Community 182 - "notifications-events.test.ts"
Cohesion: 0.11
Nodes (15): DELETE, PATCH, DELETE, PATCH, POST, cookieState, demoDir, mockedAuth (+7 more)

### Community 183 - "Maintenance Status"
Cohesion: 0.43
Nodes (5): isMaintenanceClosed(), isMaintenanceEditable(), cases, futureISO, pastISO

### Community 184 - "Referentiel FTS Query"
Cohesion: 0.43
Nodes (5): buildFtsQuery(), fold(), quote(), STOP_WORDS, SYNONYM_GROUPS

### Community 185 - "Dashboard Quick Return (2)"
Cohesion: 0.43
Nodes (4): getReturnEligibility(), isSameUser(), ReturnDenialReason, ReturnEligibilityInput

### Community 186 - "Migration Script Tests (2)"
Cohesion: 0.33
Nodes (5): client(), ROOT, SCRIPT, seedVehicles(), tmpDir

### Community 187 - "Mission Report PDF (2)"
Cohesion: 0.29
Nodes (4): MissionReportPdfData, DATA, extractText(), SIGNATURES

### Community 188 - "Menu Settings Tests"
Cohesion: 0.47
Nodes (5): PATCH, callPatch(), makePatchRequest(), mockedAuth, seedMenuSettings()

### Community 189 - "sw.test.ts"
Cohesion: 0.29
Nodes (3): FakeClient, Listener, source

### Community 191 - "Demo Banner"
Cohesion: 0.47
Nodes (3): DemoBanner(), DEMO_SIMULATED_EVENT, demo

### Community 192 - "Calendar View Switcher"
Cohesion: 0.40
Nodes (5): CalendarViewSwitcher(), CalendarViewSwitcherProps, VIEWS, CALENDAR_VIEW_LABELS, CalendarViewMode

### Community 194 - "Demo DB Routing"
Cohesion: 0.33
Nodes (5): cookieState, created, failing, FakeClient, loadDb()

### Community 195 - "PdfReader.test.tsx"
Cohesion: 0.33
Nodes (4): getDocument, getPage, RenderedViewport, renderPage

### Community 196 - "QRUniformsPage.test.tsx"
Cohesion: 0.33
Nodes (4): CATALOG, ENCODED, mockPush, mockRouter

### Community 197 - "add-checkout-photos-and-dossier-tickets.test.ts"
Cohesion: 0.40
Nodes (3): migrate(), run, SCRIPT

### Community 198 - "DT Filters Hook Tests"
Cohesion: 0.50
Nodes (4): applyLastUrl(), lastUrl(), nav, NOW

### Community 200 - "add-trip-photos-skipped-in.test.ts"
Cohesion: 0.40
Nodes (3): migrate(), run, SCRIPT

## Knowledge Gaps
- **5 isolated node(s):** `RFC-5987`, `RFC-2426`, `RFC-5987`, `{ GET, POST }`, `{ handlers, signIn, signOut }`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2184 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `auth` connect `auth` to `Uniforms Catalog & Loans`, `Auth & DB Core`, `Signed Report Mode Tests`, `ul-scoping.test.ts`, `Login & Env`, `Fleet Tracking API Routes`, `Integration Test Setup`, `Fleet Tasks Store`, `unauthorizedResponse`, `process/route.ts`, `isInactive`, `Reservation Eligibility`, `Fleet Attachments`, `User & License Test Seeds`, `Vehicle Connection Tests`, `missions.test.ts`, `demo-status.test.ts`, `daily-mileage-check/route.ts`, `Check-in Tests`, `Incident PDF Document`, `Maintenance Events Tests`, `Inventory Stock Tests (2)`, `integration/fleet-tracking-contacts.test.ts`, `Mission Report Tests`, `Mileage Anomaly & Check-in`, `inventory-adjust.test.ts`, `expense-budgets.test.ts`, `integration/fleet-tracking-controls.test.ts`, `Media Refs & File Route`, `Incident Dossier Tests (2)`, `Checkout & Push Tests`, `QR Stock Tests`, `Root Layout & Banners`, `notifications-events.test.ts`, `License Lifecycle Tests`, `Inventory Stock Tests`, `MCP Tokens`, `Menu Settings Tests`, `Vehicle Brand Connection`, `themes/[key]/route.ts`, `ref_vitest`, `Demo Refresh`, `Mission Access & Incident Alerts`, `Expense Workflow Roles`, `api/trips/route.ts`, `Vehicle Photo Tests`, `MCP Server Tools (2)`, `integration/fleet-tracking-dossiers.test.ts`, `Incident Dossier Tests`, `vehicle-documents.test.ts`, `incidents/[id]/route.ts`, `Fleet Task Attachment Tests`, `expenses.test.ts`, `vehicle-connection.ts`, `Referentiel Tests`, `UL QR Token Tests`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **What connects `RFC-5987`, `RFC-2426`, `RFC-5987` to the rest of the system?**
  _5 weakly-connected nodes found - possible missing edges._
- **Should `Uniforms Catalog & Loans` be split into smaller, more focused modules?**
  _Cohesion score 0.029987760097919217 - nodes in this community are weakly interconnected._
- **Why does `db` connect `Auth & DB Core` to `Uniforms Catalog & Loans`, `auth`, `ul-scoping.test.ts`, `Daily Alerts Detection`, `Fleet Tracking API Routes`, `Fleet Tasks Store`, `unauthorizedResponse`, `process/route.ts`, `isInactive`, `Reservation Eligibility`, `contacts/[id]/route.ts`, `Fleet Controls`, `daily-mileage-check/route.ts`, `Expense Stats PDF`, `Check-in Tests`, `Incident PDF Document`, `Mileage Anomaly & Check-in`, `Expense PDF Signature Layout`, `Media Refs & File Route`, `Checkout & Push Tests`, `dossiers.ts`, `Expense PDF Sealing`, `MCP Tokens`, `Uniforms History Cursor`, `Vehicle Brand Connection`, `themes/[key]/route.ts`, `Mission Access & Incident Alerts`, `Expense Workflow Roles`, `api/trips/route.ts`, `Mission Report Updates`, `Renault Connect Client`, `Expense Sealing Chain Tests`, `integration/fleet-tracking-dossiers.test.ts`, `vehicle-documents.test.ts`, `incidents/[id]/route.ts`, `Mission Report Creation`, `vehicle-connection.ts`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `auth` be split into smaller, more focused modules?**
  _Cohesion score 0.044977511244377814 - nodes in this community are weakly interconnected._
- **Why does `getErrorMessage()` connect `unauthorizedResponse` to `Uniforms Catalog & Loans`, `auth`, `Auth & DB Core`, `Daily Alerts Detection`, `Fleet Tracking API Routes`, `Fleet Tasks Store`, `process/route.ts`, `contacts/[id]/route.ts`, `Fleet Attachments`, `Fleet Controls`, `daily-mileage-check/route.ts`, `contacts/vcard/route.ts`, `integration/fleet-tracking-contacts.test.ts`, `Media Refs & File Route`, `Checkout & Push Tests`, `MCP Tokens`, `Web Push Client`, `Vehicle Brand Connection`, `Demo Refresh`, `Mission Access & Incident Alerts`, `attachmentRoutes.ts`, `Renault Connect Client`, `integration/fleet-tracking-dossiers.test.ts`, `vehicle-documents.test.ts`, `vehicle-connection.ts`, `integration/fleet-tracking-overview.test.ts`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `Auth & DB Core` be split into smaller, more focused modules?**
  _Cohesion score 0.05753391472868217 - nodes in this community are weakly interconnected._