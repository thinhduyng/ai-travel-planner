import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { formatCurrency, loadLocale, saveLocale, type Locale } from './storage';
import type { Place, Violation } from './types';

export const CATEGORIES: { id: string; vi: string; en: string }[] = [
  { id: 'street_food', vi: 'Ẩm thực đường phố', en: 'Street food' },
  { id: 'cafe', vi: 'Cà phê', en: 'Cafe' },
  { id: 'museum', vi: 'Bảo tàng', en: 'Museum' },
  { id: 'landmark', vi: 'Địa danh', en: 'Landmark' },
  { id: 'market', vi: 'Chợ', en: 'Market' },
  { id: 'religious_site', vi: 'Tôn giáo', en: 'Religious site' },
  { id: 'park_nature', vi: 'Công viên', en: 'Park & nature' },
  { id: 'restaurant', vi: 'Nhà hàng', en: 'Restaurant' },
  { id: 'art_culture', vi: 'Nghệ thuật & Văn hóa', en: 'Art & culture' },
  { id: 'entertainment', vi: 'Giải trí', en: 'Entertainment' },
  { id: 'nightlife', vi: 'Về đêm', en: 'Nightlife' },
  { id: 'shopping_mall', vi: 'Trung tâm thương mại', en: 'Shopping mall' },
];

export const DISTRICTS: string[] = [
  'Quận 1',
  'Quận 3',
  'Quận 4',
  'Quận 5',
  'Quận 6',
  'Quận 7',
  'Quận 8',
  'Quận 10',
  'Quận 11',
  'Bình Thạnh',
  'Phú Nhuận',
  'Tân Bình',
  'Tân Phú',
  'Gò Vấp',
  'Bình Tân',
  'Thủ Đức',
  'Thủ Đức (Quận 2)',
  'Thủ Đức (Quận 9)',
  'Củ Chi',
  'Cần Giờ',
];

export const PRESET_INTERESTS: { key: string; vi: string; en: string }[] = [
  { key: 'street_food', vi: 'Ẩm thực đường phố', en: 'Street food' },
  { key: 'history', vi: 'Lịch sử', en: 'History' },
  { key: 'cafe', vi: 'Cà phê', en: 'Cafe' },
  { key: 'photography', vi: 'Nhiếp ảnh', en: 'Photography' },
  { key: 'culture', vi: 'Văn hóa', en: 'Culture' },
  { key: 'architecture', vi: 'Kiến trúc', en: 'Architecture' },
  { key: 'nightlife', vi: 'Khám phá về đêm', en: 'Nightlife' },
  { key: 'nature', vi: 'Thiên nhiên', en: 'Nature' },
  { key: 'art', vi: 'Nghệ thuật', en: 'Art' },
  { key: 'food', vi: 'Ẩm thực', en: 'Food' },
  { key: 'local_life', vi: 'Đời sống địa phương', en: 'Local life' },
  { key: 'shopping', vi: 'Mua sắm', en: 'Shopping' },
  { key: 'entertainment', vi: 'Giải trí', en: 'Entertainment' },
  { key: 'family', vi: 'Gia đình', en: 'Family' },
  { key: 'view', vi: 'Ngắm cảnh', en: 'Scenic views' },
  { key: 'religion', vi: 'Tín ngưỡng', en: 'Religion' },
  { key: 'music', vi: 'Âm nhạc', en: 'Music' },
];

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekdayKey = (typeof WEEKDAYS)[number];

const VI = {
  brand: 'Đi Sài Gòn',
  navLabel: 'Thanh điều hướng chính',
  navHome: 'Trang chủ',
  navExplore: 'Khám phá',
  navGroups: 'Nhóm',
  navAccount: 'Tài khoản',
  signIn: 'Đăng nhập',
  signOut: 'Đăng xuất',
  back: 'Quay lại',
  backHome: 'Quay lại trang chủ',
  close: 'Đóng',
  cancel: 'Hủy',
  save: 'Lưu',
  apply: 'Áp dụng',
  edit: 'Chỉnh sửa',
  done: 'Hoàn tất',
  undo: 'Hoàn tác',
  reset: 'Đặt lại',
  clearFilters: 'Xóa bộ lọc',
  clear: 'Xóa',
  showMore: 'Hiển thị thêm',
  seeMore: 'Xem thêm…',
  seeAll: 'Xem tất cả',
  viewDetail: 'Xem chi tiết',
  viewDetailArrow: 'Xem chi tiết →',
  cityName: 'TP. Hồ Chí Minh',

  // Home / Explore (v3)
  quickSearchAria: 'Tìm nhanh',
  chooseDistrictPlaceholder: 'Chọn khu vực…',
  chooseTimePlaceholder: 'Chọn thời gian…',
  chooseCategoryPlaceholder: 'Chọn loại hình…',
  categoryFieldLabel: 'Loại hình',
  exploreSaigonTitle: 'Khám phá Sài Gòn',
  homeTeaserSubtitle: (n: number) => `${n} địa điểm uy tín, từ quán ăn vỉa hè đến bảo tàng.`,
  viewModeAria: 'Chế độ hiển thị',
  viewModeGrid: 'Lưới',
  viewModeGridAndMap: 'Lưới và bản đồ',
  paginationAria: 'Phân trang',
  prevPage: 'Trang trước',
  nextPage: 'Trang sau',
  showingRangeOf: (start: number, end: number, total: number) =>
    `Hiển thị ${start}–${end} trong ${total} địa điểm`,
  priceSegmentLabel: 'Phân khúc',
  allSegments: 'Mọi phân khúc',
  openAtLabel: 'Mở cửa lúc',
  openAtSummary: (wk: string, time: string) => `mở cửa ${wk} ${time}`,
  wheelDayCol: 'Thứ',
  wheelHourCol: 'Giờ',
  wheelMinuteCol: 'Phút',
  vietnamTimeNote: 'Giờ Việt Nam (UTC+7).',
  openUntil: (time: string) => `Mở cửa đến ${time}`,
  openAllDay: 'Mở cửa cả ngày',
  breadcrumbNewPlan: 'Kế hoạch mới',
  breadcrumbSavedPlan: 'Lịch trình đã lưu',

  // Home / Explore
  heroTitle: 'Lên kế hoạch khám phá Sài Gòn cùng bạn bè',
  heroSubtitleMobile: 'Xếp lịch theo giờ mở cửa, dễ dàng kiểm soát chi phí cho từng thành viên.',
  heroSubtitleDesktop: 'Khám phá và tối ưu lịch trình, lộ trình xe hai bánh, đồng thời kiểm soát chi phí cho cả nhóm.',
  startPlanning: 'Bắt đầu lập kế hoạch',
  explorePlaces: 'Khám phá địa điểm',
  threeStepsTitle: '3 bước lên lịch trình',
  step1Short: 'Tạo nhóm',
  step1Desc: 'Mời bạn bè, đặt ngân sách.',
  step2Short: 'Chọn địa điểm',
  step2Desc: 'Ghim nơi muốn đi.',
  step3Short: 'Lưu lịch trình',
  step3Desc: 'Cả nhóm cùng xem.',
  seeAllPlacesCount: (n: number) => `Xem tất cả ${n} địa điểm`,
  trustedPlacesSubtitle: (n: number) => `${n} địa điểm uy tín tại TP. Hồ Chí Minh.`,
  placesSortedByName: (n: number) => `${n} địa điểm · xếp theo tên`,
  viewingOfPlaces: (shown: number, total: number) => `Đang xem ${shown}/${total} địa điểm`,
  filterBtn: 'Bộ lọc',
  mapBtn: 'Bản đồ',
  listBtn: 'Danh sách',
  filterCountChip: (n: number) => `${n} bộ lọc`,
  resultCount: (n: number) => `${n} địa điểm`,
  noPlacesFound: 'Không tìm thấy địa điểm nào phù hợp với bộ lọc hiện tại.',
  tryClearingFilters: 'Vui lòng thử bỏ bớt điều kiện lọc để xem thêm địa điểm.',

  // Filters
  filterCategory: 'Loại hình địa điểm',
  allCategories: 'Tất cả danh mục',
  filterDistrict: 'Khu vực',
  allDistricts: 'Tất cả khu vực',
  filterPrice: 'Khoảng giá',
  allPrices: 'Mọi khoảng giá',
  pricePrefix: 'Mức giá',
  filterOpeningHours: 'Giờ mở cửa',
  filterOpeningHint: 'Chọn cả ngày và giờ trong tuần (giờ Việt Nam, UTC+7).',
  timeSlotLabel: 'Khung giờ',
  viewFilteredPlaces: (n: number) => `Xem ${n} địa điểm`,
  freeLabel: 'Miễn phí',
  ticketShort: (price: string) => `Vé ${price}`,

  // Place Detail
  openNow: 'Đang mở cửa',
  closedNow: 'Đang đóng cửa',
  openInOsm: 'Mở trên OpenStreetMap',
  menuKindTicket: 'Vé vào cửa',
  menuKindFood: 'Món ăn',
  menuKindDrink: 'Thức uống',
  menuKindService: 'Dịch vụ',
  showRouteMap: 'Xem bản đồ lộ trình',
  hideRouteMap: 'Ẩn bản đồ lộ trình',
  moveUp: 'Đưa lên trên',
  moveDown: 'Đưa xuống dưới',
  searchCatalogPlaceholder: 'Tìm theo tên địa điểm',
  ticketAdmission: (price: string) => `Vé tham quan: ${price}/người`,
  freeAdmission: 'Miễn phí vé vào cửa',
  indoorSpace: 'Không gian trong nhà',
  outdoorSpace: 'Không gian ngoài trời',
  mixedSpace: 'Không gian trong nhà và ngoài trời',
  typicalDuration: (min: number) => `Thời gian tham quan khoảng ${min} phút`,
  openingHoursTitle: 'Giờ hoạt động',
  closedLabel: 'Đóng cửa',
  selectedDayTag: '(đã chọn)',
  todayTag: '(hôm nay)',
  servicesMenuTitle: 'Thông tin dịch vụ',
  noPriceYet: 'Chưa có giá',
  dataSourceLabel: 'Nguồn dữ liệu:',
  officialSite: 'Trang chính thức',
  mapAttribution: 'Bản đồ ©',
  imageSource: 'Nguồn hình ảnh:',
  weatherData: 'Dữ liệu thời tiết:',
  weatherForecast: 'Dự báo thời tiết:',
  placeActivityTitle: 'Hoạt động của bạn',
  addWantToGo: 'Muốn đi',
  wantToGoAdded: 'Đã thêm vào danh sách muốn đi',
  checkIn: 'Đánh dấu đã ghé',
  checkInAdded: 'Đã đánh dấu đã ghé',
  reviewsTitle: 'Đánh giá',
  noReviews: 'Chưa có đánh giá nào.',
  activitySignIn: 'Đăng nhập để lưu hoạt động cá nhân.',
  activityError: 'Không thể tải hoạt động lúc này.',
  activityLoading: 'Đang tải hoạt động…',
  visitedPlacesTitle: 'Bản đồ nơi đã ghé',
  visitMapLoading: 'Đang tải bản đồ nơi đã ghé…',
  visitMapEmpty: 'Chưa có địa điểm nào được đánh dấu đã ghé.',

  // Account & Sign-in
  accountTitle: 'Tài khoản',
  personalInterests: 'Sở thích cá nhân',
  otherInterestPlaceholder: 'Sở thích khác',
  saveChanges: 'Lưu thay đổi',
  savedChanges: 'Đã lưu thay đổi.',
  displayLanguage: 'Ngôn ngữ hiển thị',
  langVi: 'Tiếng Việt',
  langEn: 'English',
  interestMaxError: 'Chỉ có thể chọn tối đa 10 sở thích.',
  interestLenError: 'Mỗi sở thích cần từ 1 đến 30 ký tự.',
  interestDupError: 'Sở thích này đã có trong danh sách.',
  signInTitle: 'Đăng nhập tài khoản',
  signInSubtitle: 'Vui lòng đăng nhập để quản lý nhóm, sở thích và tạo lịch trình cùng bạn bè.',
  usernameLabel: 'Tên đăng nhập',
  passwordLabel: 'Mật khẩu',
  signingIn: 'Đang đăng nhập…',
  invalidCredentials: 'Tên đăng nhập hoặc mật khẩu chưa chính xác. Vui lòng thử lại.',
  rateLimited: (sec?: number) =>
    sec
      ? `Thử đăng nhập quá nhiều lần. Vui lòng đợi khoảng ${sec} giây rồi thử lại.`
      : 'Thử đăng nhập quá nhiều lần. Vui lòng đợi trong giây lát rồi thử lại.',

  // Join
  joinTitle: 'Bạn nhận được lời mời tham gia một nhóm',
  joinSubtitle: 'Liên kết dùng một lần và sẽ hết hạn sau 24 giờ.',
  joinGroupBtn: 'Tham gia nhóm',
  joiningGroup: 'Đang tham gia nhóm…',
  signInToJoinHint: 'Vui lòng đăng nhập để tham gia nhóm.',
  inviteNotSavedNote: 'Mã mời sẽ không được lưu lại trên thiết bị.',
  inviteMissingTitle: 'Liên kết mời không hợp lệ',
  inviteMissingDesc: 'Vui lòng kiểm tra lại liên kết đầy đủ từ thành viên trong nhóm hoặc yêu cầu liên kết mời mới.',
  inviteInvalidError: 'Liên kết mời đã hết hạn, đã được sử dụng hoặc không hợp lệ.',
  signedInAs: (id: string) => `Đang đăng nhập với tài khoản ${id}`,
  switchAccount: 'Đổi tài khoản',

  // Groups
  recentGroups: 'Nhóm gần đây',
  groupTitle: (shortId: string) => `Nhóm #${shortId}`,
  memberCount: (n: number) => `${n} thành viên`,
  createNewPlan: 'Tạo kế hoạch mới',
  groupBudget: 'Ngân sách nhóm',
  groupBudgetHelp: 'Tổng ngân sách cho mỗi kế hoạch của nhóm. Mọi thành viên đều có thể chỉnh sửa.',
  membersAndCaps: 'Thành viên và ngân sách cá nhân',
  effectiveCapPrefix: 'Mức chi tối đa chung cho mỗi người hiện là',
  noCapSetYet: 'Hiện chưa có thành viên nào đặt mức chi tối đa.',
  youTag: '(bạn)',
  unlimited: 'Không giới hạn',
  yourPersonalCap: 'Ngân sách cá nhân của bạn',
  currentlyActive: '· Đang áp dụng',
  setBudgetOption: 'Thiết lập ngân sách',
  maxBudgetAria: 'Mức ngân sách tối đa',
  zeroCapHint: '· Chỉ ghé các địa điểm miễn phí',
  capCannotRevertNote: 'Sau khi lưu, vẫn đổi được số tiền nhưng không thể quay lại “Không giới hạn”.',
  saveBudget: 'Lưu ngân sách',
  editGroupBudgetTitle: 'Chỉnh sửa ngân sách nhóm',
  inviteMembers: 'Mời thành viên',
  inviteDesc: 'Liên kết dùng một lần và sẽ hết hạn sau 24 giờ. Người nhận cần đăng nhập để tham gia.',
  createInviteLink: 'Tạo liên kết mời',
  copyLink: 'Sao chép liên kết',
  copied: 'Đã sao chép',
  inviteExpiryNote: (hhmm: string) => `Hết hạn sau ${hhmm} · Liên kết chỉ hiển thị một lần`,
  savedPlansTitle: 'Lịch trình đã lưu',
  savedOnDevice: 'Lưu trên thiết bị này',
  noSavedPlansDevice: 'Nhóm chưa có lịch trình nào được lưu.',
  sharedBadge: 'Đã chia sẻ',
  unfinishedDraftsTitle: 'Bản nháp chưa hoàn tất',
  unfinishedDraftsPrivateNote: 'Chỉ mình bạn nhìn thấy cho đến khi nhấn Lưu kế hoạch.',
  draftBadge: 'Bản nháp',
  draftStateCandidates: 'Chờ xác nhận địa điểm',
  draftStateSchedulePending: 'Chờ tạo lịch trình',
  draftStateReview: 'Đang xem lại lịch trình',
  planStopsAndTotal: (stops: number, total: string) => `${stops} điểm dừng · ${total}`,
  draftSummaryMeta: (candidates: number, stops: number) =>
    stops > 0 ? `${stops} điểm dừng` : `${candidates} địa điểm gợi ý`,
  myGroups: 'Nhóm của bạn',
  openPlanByIdPlaceholder: 'Nhập mã lịch trình để mở',
  openBtn: 'Mở',
  noGroupsTitle: 'Chưa có nhóm nào',
  noGroupsDesc: 'Tạo một nhóm mới để lên kế hoạch cùng bạn bè, hoặc nhập mã nhóm sẵn có để mở nhanh.',
  createGroupTitle: 'Tạo nhóm mới',
  createGroupCapLabel: 'Ngân sách nhóm dự kiến (₫)',
  createGroupBtn: 'Tạo nhóm',
  openGroupByIdLabel: 'Hoặc mở nhóm bằng mã',
  openGroupByIdPlaceholder: 'Nhập mã nhóm',
  invalidAmountError: 'Vui lòng nhập số tiền hợp lệ lớn hơn hoặc bằng 0.',
  groupIdCopyLabel: (id: string) => `Mã nhóm: ${id}`,

  // Stepper
  planningProgress: 'Tiến trình lập kế hoạch',
  newPlanForGroup: (shortId: string) => `Kế hoạch mới · Nhóm #${shortId}`,
  step1Label: '1. Chuyến đi',
  step2Label: '2. Địa điểm đề xuất',
  step3Label: '3. Lịch trình',

  // Step 1 Trip Setup
  tripTitle: 'Chuyến đi',
  privateDraftNote: 'Bản nháp riêng tư — chỉ chia sẻ với nhóm sau khi lưu.',
  departureDateTitle: 'Ngày khởi hành',
  consecutiveDaysRule: 'Từ 1–7 ngày liên tiếp',
  prevWeek: 'Tuần trước',
  nextWeek: 'Tuần tiếp theo',
  monthYear: (m: number, y: number) => `Tháng ${m} năm ${y}`,
  daysCount: (n: number) => `${n} ngày`,
  dailyHoursTitle: 'Khung giờ hoạt động mỗi ngày',
  placeNameLabel: 'Địa điểm',
  startTimeLabel: 'Giờ bắt đầu',
  endTimeLabel: 'Giờ kết thúc',
  dailyHoursHelp: 'Theo giờ Việt Nam (UTC+7). Giờ kết thúc phải sau giờ bắt đầu.',
  dailyHoursError: 'Giờ kết thúc phải sau giờ bắt đầu.',
  startPlaceTitle: 'Địa điểm xuất phát',
  changeBtn: 'Thay đổi',
  startPlaceHelp: (n: number) => `Chọn từ ${n} địa điểm, thời gian di chuyển được tính theo xe máy.`,
  chooseStartPlaceTitle: 'Chọn địa điểm xuất phát',
  searchPlacePlaceholder: 'Tìm tên địa điểm hoặc quận…',
  selectionMethodTitle: 'Phương thức lựa chọn địa điểm',
  aiModeTitle: 'Nhận đề xuất địa điểm',
  aiModeDesc: 'Dựa trên sở thích và ngân sách nhóm, có thể chỉnh sửa trước khi xếp lịch.',
  manualModeTitle: 'Tự chọn địa điểm',
  manualModeDesc: 'Chọn từ danh sách ở trang Khám phá.',
  manualPickCount: (n: number) => `Đã chọn ${n} địa điểm (tối đa 12)`,
  manualPickEmpty: 'Vui lòng chọn ít nhất 1 địa điểm để tạo bản nháp.',
  proposePlacesBtn: 'Đề xuất địa điểm',
  createManualDraftBtn: 'Tiếp tục với địa điểm đã chọn',
  waitUpTo90s: 'Vui lòng đợi trong giây lát, tối đa 90 giây',

  // Waiting (M11)
  privateDraftBadge: 'Bản nháp riêng tư',
  waitingCandidatesTitle: 'Đang tìm địa điểm phù hợp cho nhóm',
  waitingScheduleTitle: (n: number) => `Đang sắp xếp lịch trình cho ${n} địa điểm`,
  waitingSubtitle: 'Vui lòng đợi trong giây lát (tối đa 90 giây) và không đóng trang.',
  elapsedAria: 'Thời gian đã xử lý',
  elapsedSeconds: (s: number) => `${s} giây`,
  max90Seconds: 'Tối đa 90 giây',
  waitingProgressAria: 'Tiến trình sắp xếp lịch trình',
  waitStep1: 'Kiểm tra giờ mở cửa',
  waitStep2: 'Tính thời gian đi xe máy',
  waitStep3: 'Đối chiếu dự báo thời tiết',
  waitStep4: 'Chọn món phù hợp với ngân sách',
  waitCandStep1: 'Đọc sở thích của các thành viên',
  waitCandStep2: 'Đối chiếu ngân sách nhóm và cá nhân',
  waitCandStep3: 'Lọc địa điểm mở cửa trong khung giờ đi',
  waitCandStep4: 'Tổng hợp danh sách địa điểm đề xuất',

  // Step 2 Candidates
  candidatesTitle: (n: number) => `${n} địa điểm được đề xuất`,
  candidatesDesc: 'Ghim những địa điểm muốn đến và loại bỏ những nơi không phù hợp. Các địa điểm còn lại có thể được xếp vào lịch.',
  warningPrefix: 'Cảnh báo:',
  draftStillPrivate: 'Bản nháp vẫn đang ở chế độ riêng tư.',
  pinPlace: 'Ghim địa điểm',
  pinnedLabel: 'Đã ghim',
  removePlace: 'Loại bỏ',
  pinnedCount: (n: number) => `Đã ghim ${n}`,
  removedCount: (n: number) => `Đã loại bỏ ${n}`,
  remainingCount: (n: number) => `Còn lại ${n} địa điểm`,
  confirmAndSchedule: 'Xác nhận và xếp lịch',
  confirmStep1Note: 'Xác nhận lần 1/2 · Danh sách sẽ được khóa sau bước này',
  schedulePendingTitle: 'Danh sách địa điểm đã được xác nhận',
  schedulePendingDesc: 'Vui lòng chọn xếp lịch tự động hoặc tự thêm địa điểm vào lịch trình.',
  generateScheduleBtn: 'Xếp lịch tự động',
  manualScheduleBtn: 'Tự tạo lịch trình thủ công',

  // Step 3 Schedule Review
  scheduleTitleMobile: 'Lịch trình',
  scheduleTitleDesktop: 'Tổng quan lịch trình',
  draftPrivacySynced: (v: number) => `Chỉ bạn có thể xem bản nháp này · Bản nháp ${v} · Đã đồng bộ`,
  draftPrivacyDesktop: (v: number) => `Chỉ bạn có thể xem · Bản nháp ${v}`,
  draftPrivacyEditing: (v: number) => `Chỉ bạn có thể xem bản nháp này · Bản nháp ${v} · Đang chỉnh sửa`,
  issuesToFixMobile: (n: number) => `Cần sửa ${n} vấn đề trước khi lưu`,
  issuesToFixDesktop: (n: number) => `${n} vấn đề cần sửa`,
  visitDaysAria: 'Ngày tham quan',
  dayStopsCount: (n: number) => `${n} địa điểm`,
  departureAt: (placeName: string) => `Khởi hành · ${placeName}`,
  gapBetweenStops: (min: number) =>
    min >= 90 ? `Khoảng trống ${min} phút · nghỉ giữa chặng` : `Khoảng cách giữa hai điểm khoảng ${min} phút`,
  stopLabel: (n: number) => `Địa điểm ${n}`,
  editTimeAndItems: 'Chỉnh sửa giờ và món ăn',
  eachMemberOneItem: 'Mỗi thành viên chọn ít nhất 1 món',
  addMenuItem: '+ Thêm món',
  removeStopBtn: 'Xóa điểm này',
  priceRecalcNote: 'Giá sẽ được tính lại khi bấm Hoàn tất.',
  addPlaceBtn: '+ Thêm địa điểm',
  addPlaceSheetTitle: 'Thêm địa điểm vào lịch trình',
  dayLabel: 'Ngày tham quan',
  indoorWithTicket: 'Trong nhà · Có vé vào cửa',
  indoorFreeTicket: 'Trong nhà · Miễn phí vé vào cửa',
  outdoorWithTicket: 'Ngoài trời · Có vé vào cửa',
  outdoorFreeTicket: 'Ngoài trời · Miễn phí vé vào cửa',
  mixedWithTicket: 'Trong nhà và ngoài trời · Có vé vào cửa',
  mixedFreeTicket: 'Trong nhà và ngoài trời · Miễn phí vé vào cửa',
  spendingTitleMobile: 'Tổng chi phí dự kiến · Toàn bộ chuyến đi',
  spendingTitleDesktop: 'Tổng chi phí dự kiến',
  spendingNoteWithCap: (cap: string) => `Đã bao gồm vé tham quan. Mỗi người chi tối đa ${cap}.`,
  spendingNoteNoCap: 'Đã bao gồm vé tham quan.',
  memberCol: 'Thành viên',
  estCostCol: 'Chi phí dự kiến',
  maxBudgetCol: 'Ngân sách tối đa',
  overBudgetBy: (amount: string) => `Vượt ngân sách ${amount}`,
  wholeGroup: 'Toàn nhóm',
  saveAndShareBtn: 'Lưu lịch trình và chia sẻ với nhóm',
  savingPlanBtn: 'Đang lưu lịch trình…',
  fixIssuesToSave: (n: number) => `Sửa ${n} vấn đề để lưu · Xác nhận lần 2/2`,
  readyToSaveNote: 'Xác nhận lần 2/2 · Lịch trình sẽ được chia sẻ với cả nhóm',
  noStopsYet: 'Chưa có địa điểm nào trong lịch trình. Vui lòng thêm ít nhất một địa điểm.',
  decreaseQty: 'Giảm số lượng',
  increaseQty: 'Tăng số lượng',
  removeItemRow: 'Bỏ món này',
  ticketsCount: (n: number) => `${n} vé`,

  // Saved Plan (M9)
  savedPlanDefaultTitle: 'Lịch trình Sài Gòn',
  savedPlanBannerTitle: 'Đã lưu lịch trình.',
  savedPlanBannerBody: (n: number) => `Cả ${n} thành viên giờ đã có thể xem.`,
  memberSpendingTitle: 'Chi phí dự kiến mỗi thành viên',
  estVsMaxCol: 'Chi phí dự kiến / Ngân sách tối đa',
  savedPlanReadOnlyNote: 'Lịch trình đã lưu có thể chỉnh sửa và sẽ được kiểm tra lại trước khi cập nhật.',
  editSavedPlan: 'Chỉnh sửa lịch trình',
  savedPlanEditNote: 'Thay đổi chỉ được gửi khi bấm lưu; hệ thống sẽ kiểm tra lại toàn bộ quy tắc.',
  saveChangesBtn: 'Lưu thay đổi',

  // Conflict (M10)
  conflictTitle: 'Bản nháp vừa được cập nhật ở nơi khác',
  conflictDesc: 'Bản nháp có thể đang mở ở tab hoặc thiết bị khác. Vui lòng dùng bản mới nhất rồi làm lại thay đổi bên dưới.',
  unsavedChangesLabel: 'Các thay đổi chưa được lưu',
  versionCompare: (cur: number, latest?: number) =>
    latest !== undefined ? `Phiên bản hiện tại: ${cur} · Phiên bản mới nhất: ${latest}` : `Phiên bản hiện tại: ${cur}`,
  useLatestVersion: 'Dùng bản mới nhất',

  // Errors
  errUnauthorized: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  errForbidden: 'Không có quyền truy cập nội dung này.',
  errNotFound: 'Không tìm thấy nội dung được yêu cầu.',
  errServiceUnavailable: 'Hệ thống tạm thời gián đoạn. Vui lòng thử lại sau giây lát.',
  errAgentUnavailable: 'Trợ lý xếp lịch tạm thời chưa sẵn sàng. Vui lòng thử lại hoặc chuyển sang chế độ thủ công.',
  errGeneric: 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.',
  retryBtn: 'Thử lại',
};

type Dict = typeof VI;

const EN: Dict = {
  brand: 'Đi Sài Gòn',
  navLabel: 'Primary navigation',
  navHome: 'Home',
  navExplore: 'Explore',
  navGroups: 'Groups',
  navAccount: 'Account',
  signIn: 'Sign in',
  signOut: 'Sign out',
  back: 'Back',
  backHome: 'Back to home',
  close: 'Close',
  cancel: 'Cancel',
  save: 'Save',
  apply: 'Apply',
  edit: 'Edit',
  done: 'Done',
  undo: 'Undo',
  reset: 'Reset',
  clearFilters: 'Clear filters',
  clear: 'Clear',
  showMore: 'Show more',
  seeMore: 'See more…',
  seeAll: 'See all',
  viewDetail: 'View details',
  viewDetailArrow: 'View details →',
  cityName: 'Ho Chi Minh City',

  quickSearchAria: 'Quick search',
  chooseDistrictPlaceholder: 'Choose district…',
  chooseTimePlaceholder: 'Choose time…',
  chooseCategoryPlaceholder: 'Choose category…',
  categoryFieldLabel: 'Category',
  exploreSaigonTitle: 'Explore Saigon',
  homeTeaserSubtitle: (n: number) => `${n} verified places, from street food stalls to museums.`,
  viewModeAria: 'Display mode',
  viewModeGrid: 'Grid',
  viewModeGridAndMap: 'Grid & map',
  paginationAria: 'Pagination',
  prevPage: 'Previous page',
  nextPage: 'Next page',
  showingRangeOf: (start: number, end: number, total: number) =>
    `Showing ${start}–${end} of ${total} places`,
  priceSegmentLabel: 'Price tier',
  allSegments: 'All tiers',
  openAtLabel: 'Open at',
  openAtSummary: (wk: string, time: string) => `open ${wk} ${time}`,
  wheelDayCol: 'Day',
  wheelHourCol: 'Hour',
  wheelMinuteCol: 'Minute',
  vietnamTimeNote: 'Vietnam time (UTC+7).',
  openUntil: (time: string) => `Open until ${time}`,
  openAllDay: 'Open all day',
  breadcrumbNewPlan: 'New plan',
  breadcrumbSavedPlan: 'Saved plan',

  heroTitle: 'Plan your Saigon trip with friends',
  heroSubtitleMobile: 'Schedule around opening hours and keep spending clear for every member.',
  heroSubtitleDesktop: 'Explore places, plan realistic motorbike routes, and keep spending clear for the whole group.',
  startPlanning: 'Start planning',
  explorePlaces: 'Explore places',
  threeStepsTitle: '3 steps to your plan',
  step1Short: 'Create a group',
  step1Desc: 'Invite friends and set budgets.',
  step2Short: 'Pick places',
  step2Desc: 'Pin must-go stops.',
  step3Short: 'Save the plan',
  step3Desc: 'Share with everyone.',
  seeAllPlacesCount: (n: number) => `See all ${n} places`,
  trustedPlacesSubtitle: (n: number) => `${n} verified places in Ho Chi Minh City.`,
  placesSortedByName: (n: number) => `${n} places · sorted by name`,
  viewingOfPlaces: (shown: number, total: number) => `Showing ${shown}/${total} places`,
  filterBtn: 'Filters',
  mapBtn: 'Map',
  listBtn: 'List',
  filterCountChip: (n: number) => `${n} filters`,
  resultCount: (n: number) => `${n} places`,
  noPlacesFound: 'No places match the current filters.',
  tryClearingFilters: 'Please try clearing some filters to see more places.',

  filterCategory: 'Category',
  allCategories: 'All categories',
  filterDistrict: 'District',
  allDistricts: 'All districts',
  filterPrice: 'Price level',
  allPrices: 'Any price',
  pricePrefix: 'Price',
  filterOpeningHours: 'Opening hours',
  filterOpeningHint: 'Pick both weekday and time (Vietnam time, UTC+7).',
  timeSlotLabel: 'Time',
  viewFilteredPlaces: (n: number) => `View ${n} places`,
  freeLabel: 'Free',
  ticketShort: (price: string) => `Ticket ${price}`,

  openNow: 'Open now',
  closedNow: 'Closed now',
  openInOsm: 'Open in OpenStreetMap',
  menuKindTicket: 'Ticket',
  menuKindFood: 'Food',
  menuKindDrink: 'Drink',
  menuKindService: 'Service',
  showRouteMap: 'Show route map',
  hideRouteMap: 'Hide route map',
  moveUp: 'Move up',
  moveDown: 'Move down',
  searchCatalogPlaceholder: 'Search by place name',
  ticketAdmission: (price: string) => `Admission: ${price}/person`,
  freeAdmission: 'Free admission',
  indoorSpace: 'Indoor',
  outdoorSpace: 'Outdoor',
  mixedSpace: 'Indoor & outdoor',
  typicalDuration: (min: number) => `Typical visit about ${min} minutes`,
  openingHoursTitle: 'Opening hours',
  closedLabel: 'Closed',
  selectedDayTag: '(selected)',
  todayTag: '(today)',
  servicesMenuTitle: 'Menu & services',
  noPriceYet: 'Price unavailable',
  dataSourceLabel: 'Sources:',
  officialSite: 'Official website',
  mapAttribution: 'Map ©',
  imageSource: 'Images:',
  weatherData: 'Weather data:',
  weatherForecast: 'Weather forecast:',
  placeActivityTitle: 'Your activity',
  addWantToGo: 'Want to go',
  wantToGoAdded: 'Added to your list',
  checkIn: 'Mark as visited',
  checkInAdded: 'Marked as visited',
  reviewsTitle: 'Reviews',
  noReviews: 'No reviews yet.',
  activitySignIn: 'Sign in to save personal activity.',
  activityError: 'Activity is unavailable right now.',
  activityLoading: 'Loading activity…',
  visitedPlacesTitle: 'Visited places map',
  visitMapLoading: 'Loading visited places map…',
  visitMapEmpty: 'No visited places yet.',

  accountTitle: 'Account',
  personalInterests: 'Personal interests',
  otherInterestPlaceholder: 'Other interest',
  saveChanges: 'Save changes',
  savedChanges: 'Changes saved.',
  displayLanguage: 'Display language',
  langVi: 'Tiếng Việt',
  langEn: 'English',
  interestMaxError: 'You can select up to 10 interests.',
  interestLenError: 'Each interest must be 1 to 30 characters.',
  interestDupError: 'This interest is already in your list.',
  signInTitle: 'Sign in',
  signInSubtitle: 'Sign in to manage groups, interests, and shared trip plans.',
  usernameLabel: 'Username',
  passwordLabel: 'Password',
  signingIn: 'Signing in…',
  invalidCredentials: 'Invalid username or password. Please try again.',
  rateLimited: (sec?: number) =>
    sec
      ? `Too many sign-in attempts. Please wait about ${sec} seconds and try again.`
      : 'Too many sign-in attempts. Please wait a moment and try again.',

  joinTitle: 'You were invited to join a group',
  joinSubtitle: 'This link is single-use and expires after 24 hours.',
  joinGroupBtn: 'Join group',
  joiningGroup: 'Joining group…',
  signInToJoinHint: 'Please sign in to join the group.',
  inviteNotSavedNote: 'The invite token will not be stored on this device.',
  inviteMissingTitle: 'Invalid invite link',
  inviteMissingDesc: 'Please check the full link from your group member or ask for a new invite link.',
  inviteInvalidError: 'This invite link is expired, already used, or invalid.',
  signedInAs: (id: string) => `Signed in as ${id}`,
  switchAccount: 'Switch account',

  recentGroups: 'Recent groups',
  groupTitle: (shortId: string) => `Group #${shortId}`,
  memberCount: (n: number) => `${n} members`,
  createNewPlan: 'Create new plan',
  groupBudget: 'Group budget',
  groupBudgetHelp: 'Total budget for each plan in this group. Any member can edit it.',
  membersAndCaps: 'Members & personal budgets',
  effectiveCapPrefix: 'The shared per-person cap is currently',
  noCapSetYet: 'No member has set a personal spending cap yet.',
  youTag: '(you)',
  unlimited: 'Unlimited',
  yourPersonalCap: 'Your personal budget',
  currentlyActive: '· Active',
  setBudgetOption: 'Set a budget',
  maxBudgetAria: 'Maximum budget amount',
  zeroCapHint: '· Free places only',
  capCannotRevertNote: 'Once saved, you can change the amount but cannot return to “Unlimited”.',
  saveBudget: 'Save budget',
  editGroupBudgetTitle: 'Edit group budget',
  inviteMembers: 'Invite members',
  inviteDesc: 'Single-use link valid for 24 hours. Recipients must sign in before joining.',
  createInviteLink: 'Create invite link',
  copyLink: 'Copy link',
  copied: 'Copied',
  inviteExpiryNote: (hhmm: string) => `Expires in ${hhmm} · Shown once only`,
  savedPlansTitle: 'Saved plans',
  savedOnDevice: 'Saved on this device',
  noSavedPlansDevice: 'No saved plans in this group yet.',
  sharedBadge: 'Shared',
  unfinishedDraftsTitle: 'Unfinished drafts',
  unfinishedDraftsPrivateNote: 'Only visible to you until you press Save.',
  draftBadge: 'Draft',
  draftStateCandidates: 'Confirming places',
  draftStateSchedulePending: 'Ready to schedule',
  draftStateReview: 'Reviewing schedule',
  planStopsAndTotal: (stops: number, total: string) => `${stops} stops · ${total}`,
  draftSummaryMeta: (candidates: number, stops: number) =>
    stops > 0 ? `${stops} stops` : `${candidates} candidates`,
  myGroups: 'Your groups',
  openPlanByIdPlaceholder: 'Enter plan ID to open',
  openBtn: 'Open',
  noGroupsTitle: 'No groups yet',
  noGroupsDesc: 'Create a new group to plan with friends, or enter an existing group ID.',
  createGroupTitle: 'Create new group',
  createGroupCapLabel: 'Total group budget (₫)',
  createGroupBtn: 'Create group',
  openGroupByIdLabel: 'Or open group by ID',
  openGroupByIdPlaceholder: 'Enter group ID',
  invalidAmountError: 'Please enter a valid amount of 0 or greater.',
  groupIdCopyLabel: (id: string) => `Group ID: ${id}`,

  planningProgress: 'Planning progress',
  newPlanForGroup: (shortId: string) => `New plan · Group #${shortId}`,
  step1Label: '1. Trip',
  step2Label: '2. Candidates',
  step3Label: '3. Schedule',

  tripTitle: 'Trip setup',
  privateDraftNote: 'Private draft — only shared with the group after saving.',
  departureDateTitle: 'Travel dates',
  consecutiveDaysRule: '1 to 7 consecutive days',
  prevWeek: 'Previous week',
  nextWeek: 'Next week',
  monthYear: (m: number, y: number) => `Month ${m}, ${y}`,
  daysCount: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
  dailyHoursTitle: 'Daily active hours',
  placeNameLabel: 'Place',
  startTimeLabel: 'Start time',
  endTimeLabel: 'End time',
  dailyHoursHelp: 'Vietnam time (UTC+7). End time must be after start time.',
  dailyHoursError: 'End time must be after start time.',
  startPlaceTitle: 'Starting place',
  changeBtn: 'Change',
  startPlaceHelp: (n: number) => `Choose from ${n} places. Travel times use motorbike routes.`,
  chooseStartPlaceTitle: 'Choose starting place',
  searchPlacePlaceholder: 'Search by place name or district…',
  selectionMethodTitle: 'How to pick places',
  aiModeTitle: 'Get suggested places',
  aiModeDesc: 'Tailored to group interests and budgets. Editable before scheduling.',
  manualModeTitle: 'Pick places manually',
  manualModeDesc: 'Select directly from the catalog.',
  manualPickCount: (n: number) => `${n} selected (up to 12)`,
  manualPickEmpty: 'Please pick at least 1 place to create a draft.',
  proposePlacesBtn: 'Suggest places',
  createManualDraftBtn: 'Continue with selected places',
  waitUpTo90s: 'Please wait a moment, up to 90 seconds',

  privateDraftBadge: 'Private draft',
  waitingCandidatesTitle: 'Finding the best places for your group',
  waitingScheduleTitle: (n: number) => `Building a schedule for ${n} places`,
  waitingSubtitle: 'Please wait a moment (up to 90 seconds) and keep this page open.',
  elapsedAria: 'Elapsed time',
  elapsedSeconds: (s: number) => `${s}s`,
  max90Seconds: 'Max 90s',
  waitingProgressAria: 'Scheduling progress',
  waitStep1: 'Checking opening hours',
  waitStep2: 'Estimating motorbike travel times',
  waitStep3: 'Checking weather forecast',
  waitStep4: 'Matching menu items to budgets',
  waitCandStep1: 'Reading member interests',
  waitCandStep2: 'Checking group and personal budgets',
  waitCandStep3: 'Filtering places open in your hours',
  waitCandStep4: 'Preparing proposed candidates',

  candidatesTitle: (n: number) => `${n} proposed places`,
  candidatesDesc: 'Pin places you want to visit and remove ones that do not fit. Remaining places may be scheduled.',
  warningPrefix: 'Warning:',
  draftStillPrivate: 'This draft is still private.',
  pinPlace: 'Pin place',
  pinnedLabel: 'Pinned',
  removePlace: 'Remove',
  pinnedCount: (n: number) => `${n} pinned`,
  removedCount: (n: number) => `${n} removed`,
  remainingCount: (n: number) => `${n} remaining`,
  confirmAndSchedule: 'Confirm & schedule',
  confirmStep1Note: 'Confirmation 1/2 · Candidate list locks after this step',
  schedulePendingTitle: 'Candidates confirmed',
  schedulePendingDesc: 'Generate a schedule automatically or build one stop by stop.',
  generateScheduleBtn: 'Generate schedule',
  manualScheduleBtn: 'Build schedule manually',

  scheduleTitleMobile: 'Schedule',
  scheduleTitleDesktop: 'Schedule overview',
  draftPrivacySynced: (v: number) => `Only you can see this draft · Draft ${v} · Synced`,
  draftPrivacyDesktop: (v: number) => `Only you can see · Draft ${v}`,
  draftPrivacyEditing: (v: number) => `Only you can see this draft · Draft ${v} · Editing`,
  issuesToFixMobile: (n: number) => `Fix ${n} ${n === 1 ? 'issue' : 'issues'} before saving`,
  issuesToFixDesktop: (n: number) => `${n} ${n === 1 ? 'issue' : 'issues'} to fix`,
  visitDaysAria: 'Trip days',
  dayStopsCount: (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`,
  departureAt: (placeName: string) => `Depart · ${placeName}`,
  gapBetweenStops: (min: number) =>
    min >= 90 ? `${min}-minute gap · break` : `About ${min} minutes between stops`,
  stopLabel: (n: number) => `Stop ${n}`,
  editTimeAndItems: 'Edit time & items',
  eachMemberOneItem: 'Each member selects at least 1 item',
  addMenuItem: '+ Add item',
  removeStopBtn: 'Remove stop',
  priceRecalcNote: 'Spending recalculates when you tap Done.',
  addPlaceBtn: '+ Add place',
  addPlaceSheetTitle: 'Add place to schedule',
  dayLabel: 'Day',
  indoorWithTicket: 'Indoor · Ticket required',
  indoorFreeTicket: 'Indoor · Free admission',
  outdoorWithTicket: 'Outdoor · Ticket required',
  outdoorFreeTicket: 'Outdoor · Free admission',
  mixedWithTicket: 'Indoor & outdoor · Ticket required',
  mixedFreeTicket: 'Indoor & outdoor · Free admission',
  spendingTitleMobile: 'Estimated spending · Whole trip',
  spendingTitleDesktop: 'Estimated spending',
  spendingNoteWithCap: (cap: string) => `Includes admission tickets. Per-person cap is ${cap}.`,
  spendingNoteNoCap: 'Includes admission tickets.',
  memberCol: 'Member',
  estCostCol: 'Estimated',
  maxBudgetCol: 'Max cap',
  overBudgetBy: (amount: string) => `Over budget by ${amount}`,
  wholeGroup: 'Group total',
  saveAndShareBtn: 'Save plan & share with group',
  savingPlanBtn: 'Saving plan…',
  fixIssuesToSave: (n: number) => `Fix ${n} ${n === 1 ? 'issue' : 'issues'} to save · Confirmation 2/2`,
  readyToSaveNote: 'Confirmation 2/2 · Will be shared with all group members',
  noStopsYet: 'No stops in this draft yet. Add at least one stop.',
  decreaseQty: 'Decrease quantity',
  increaseQty: 'Increase quantity',
  removeItemRow: 'Remove item',
  ticketsCount: (n: number) => `${n} ${n === 1 ? 'ticket' : 'tickets'}`,

  savedPlanDefaultTitle: 'Saigon itinerary',
  savedPlanBannerTitle: 'Plan saved.',
  savedPlanBannerBody: (n: number) => `All ${n} members can now view it.`,
  memberSpendingTitle: 'Estimated spending per member',
  estVsMaxCol: 'Estimated / Max cap',
  savedPlanReadOnlyNote: 'Saved plans can be edited and are fully revalidated before updating.',
  editSavedPlan: 'Edit itinerary',
  savedPlanEditNote: 'Changes are sent only when you save; the backend rechecks every rule.',
  saveChangesBtn: 'Save changes',

  conflictTitle: 'Draft was updated elsewhere',
  conflictDesc: 'This draft may be open in another tab or device. Load the latest version and reapply your change below.',
  unsavedChangesLabel: 'Unsaved change',
  versionCompare: (cur: number, latest?: number) =>
    latest !== undefined ? `Current version: ${cur} · Latest version: ${latest}` : `Current version: ${cur}`,
  useLatestVersion: 'Use latest version',

  errUnauthorized: 'Your session has expired. Please sign in again.',
  errForbidden: 'You do not have permission to view this content.',
  errNotFound: 'The requested item was not found.',
  errServiceUnavailable: 'Service is temporarily unavailable. Please try again shortly.',
  errAgentUnavailable: 'The scheduling assistant is temporarily unavailable. Please retry or switch to manual mode.',
  errGeneric: 'Something went wrong. Please try again.',
  retryBtn: 'Try again',
};

const DICTS: Record<Locale, Dict> = { vi: VI, en: EN };

export function translateAgentWarning(raw: string, locale: Locale): string {
  if (locale === 'en') return raw;
  if (raw.startsWith('Repair limit reached (2 rounds)')) {
    return 'Đã hết 2 lượt tự động sửa lỗi. Vui lòng kiểm tra các vấn đề được đánh dấu trước khi lưu.';
  }
  if (raw.startsWith('Tool call limit reached (12 calls)')) {
    return 'Trợ lý đã dùng hết 12 lượt xử lý. Vui lòng kiểm tra kỹ bản nháp trước khi lưu.';
  }
  if (raw.startsWith('Time limit reached (90s)')) {
    return 'Trợ lý đã chạy hết 90 giây. Vui lòng kiểm tra kỹ bản nháp trước khi lưu.';
  }
  if (raw.startsWith('Model candidate output failed schema check')) {
    return 'Kết quả đề xuất bị lỗi định dạng, hệ thống đang hiển thị các địa điểm phù hợp nhất. Vui lòng kiểm tra kỹ trước khi xác nhận.';
  }
  return raw;
}

export function translateViolationMessage(v: Violation, locale: Locale): string {
  const member = v.member_id || (locale === 'vi' ? 'Thành viên' : 'Member');
  if (locale === 'en') {
    switch (v.rule) {
      case 'opening_hours':
        return 'place is closed during this time.';
      case 'travel':
        return 'not enough motorbike travel time from the previous stop.';
      case 'travel_data':
        return 'travel time data between these two places is unavailable.';
      case 'rain':
        return 'rain likely (over 60%) at an outdoor place.';
      case 'forecast':
      case 'weather_data':
        return 'weather forecast unavailable; cannot save yet.';
      case 'member_selection':
        return `${member} has not selected an item at this stop.`;
      case 'admission':
        return `${member} has not selected an admission ticket.`;
      case 'personal_cap':
        return `${member} exceeds the personal spending cap.`;
      case 'group_cap':
        return 'total spending exceeds the group budget.';
      case 'pinned':
        return 'a pinned place is missing from the schedule.';
      case 'removed':
        return 'a removed place is still in the schedule.';
      case 'schema':
      case 'place':
      case 'price_data':
      case 'spending':
        return 'this stop has an invalid schedule entry; please review.';
      default:
        return 'there is an issue to review at this stop.';
    }
  }
  switch (v.rule) {
    case 'opening_hours':
      return 'địa điểm chưa mở cửa vào giờ này.';
    case 'travel':
      return 'không đủ thời gian di chuyển từ điểm trước.';
    case 'travel_data':
      return 'chưa có dữ liệu di chuyển giữa hai điểm.';
    case 'rain':
      return 'có thể mưa (trên 60%), địa điểm ngoài trời.';
    case 'forecast':
    case 'weather_data':
      return 'chưa có dự báo thời tiết, chưa thể lưu.';
    case 'member_selection':
      return `${member} chưa chọn món ở điểm này.`;
    case 'admission':
      return `${member} chưa chọn vé vào cửa.`;
    case 'personal_cap':
      return `${member} đang vượt mức chi tối đa.`;
    case 'group_cap':
      return 'tổng chi phí vượt ngân sách nhóm.';
    case 'pinned':
      return 'thiếu địa điểm đã ghim.';
    case 'removed':
      return 'có địa điểm đã loại bỏ trong lịch trình.';
    case 'schema':
    case 'place':
    case 'price_data':
    case 'spending':
      return 'lịch trình chưa hợp lệ ở điểm này, vui lòng kiểm tra lại.';
    default:
      return 'có vấn đề cần kiểm tra ở điểm này.';
  }
}

export function categoryLabel(category: string, categoryVi: string | undefined, locale: Locale): string {
  const found = CATEGORIES.find((c) => c.id === category);
  if (found) return locale === 'vi' ? found.vi : found.en;
  return categoryVi || category;
}

export function interestLabel(raw: string, locale: Locale): string {
  const found = PRESET_INTERESTS.find((i) => i.key.toLowerCase() === raw.toLowerCase());
  if (found) return locale === 'vi' ? found.vi : found.en;
  return raw;
}

export function weekdayShort(day: WeekdayKey, locale: Locale): string {
  const mapVi: Record<WeekdayKey, string> = {
    mon: 'T2',
    tue: 'T3',
    wed: 'T4',
    thu: 'T5',
    fri: 'T6',
    sat: 'T7',
    sun: 'CN',
  };
  const mapEn: Record<WeekdayKey, string> = {
    mon: 'Mon',
    tue: 'Tue',
    wed: 'Wed',
    thu: 'Thu',
    fri: 'Fri',
    sat: 'Sat',
    sun: 'Sun',
  };
  return locale === 'vi' ? mapVi[day] : mapEn[day];
}

export function weekdayFull(day: WeekdayKey, locale: Locale): string {
  const mapVi: Record<WeekdayKey, string> = {
    mon: 'Thứ Hai',
    tue: 'Thứ Ba',
    wed: 'Thứ Tư',
    thu: 'Thứ Năm',
    fri: 'Thứ Sáu',
    sat: 'Thứ Bảy',
    sun: 'Chủ nhật',
  };
  const mapEn: Record<WeekdayKey, string> = {
    mon: 'Monday',
    tue: 'Tuesday',
    wed: 'Wednesday',
    thu: 'Thursday',
    fri: 'Friday',
    sat: 'Saturday',
    sun: 'Sunday',
  };
  return locale === 'vi' ? mapVi[day] : mapEn[day];
}

export const PRICE_SEGMENTS: { level: string; vi: string; en: string }[] = [
  { level: '1', vi: 'Bình dân', en: 'Budget' },
  { level: '2', vi: 'Vừa phải', en: 'Moderate' },
  { level: '3', vi: 'Khá cao', en: 'Upscale' },
  { level: '4', vi: 'Cao cấp', en: 'Luxury' },
];

export function priceSegmentLabel(level: number | string, locale: Locale): string {
  const found = PRICE_SEGMENTS.find((s) => s.level === String(level));
  if (found) return locale === 'vi' ? found.vi : found.en;
  return locale === 'vi' ? 'Vừa phải' : 'Moderate';
}

export function formatPlacePrice(place: Place, locale: Locale): string {
  if (place.ticket_price_vnd !== null && place.ticket_price_vnd > 0) {
    const formatted = formatCurrency(place.ticket_price_vnd, locale);
    return locale === 'vi' ? `Vé ${formatted}` : `Ticket ${formatted}`;
  }
  if (
    place.ticket_price_vnd === 0 &&
    ['landmark', 'museum', 'religious_site', 'park_nature', 'art_culture'].includes(place.category)
  ) {
    return locale === 'vi' ? 'Miễn phí' : 'Free';
  }
  return priceSegmentLabel(place.price_level || 2, locale);
}

export function formatPlaceClosingHint(place: Place, locale: Locale): string | null {
  const today = getVietnamWeekday();
  const periods = place.opening_hours?.[today];
  if (!periods || periods.length === 0) return null;
  if (periods.some(([open, close]) => open === '00:00' && (close === '23:59' || close === '24:00'))) {
    return locale === 'vi' ? 'Mở cửa cả ngày' : 'Open all day';
  }
  const lastClose = periods[periods.length - 1][1];
  if (!lastClose) return null;
  return locale === 'vi' ? `Mở cửa đến ${lastClose}` : `Open until ${lastClose}`;
}

export function getVietnamNowParts(): { weekday: WeekdayKey; hour: number; minute: number } {
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const idx = vn.getUTCDay();
  const weekday: WeekdayKey = idx === 0 ? 'sun' : WEEKDAYS[idx - 1];
  const hour = vn.getUTCHours();
  const rawMin = vn.getUTCMinutes();
  const minute = Math.floor(rawMin / 15) * 15;
  return { weekday, hour, minute };
}

export function getVietnamTodayIso(): string {
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export function getVietnamWeekday(): WeekdayKey {
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const idx = vn.getUTCDay(); // 0=Sun..6=Sat
  return idx === 0 ? 'sun' : WEEKDAYS[idx - 1];
}

export function weekdayFromIsoDate(isoDate: string): WeekdayKey {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const idx = dt.getUTCDay();
  return idx === 0 ? 'sun' : WEEKDAYS[idx - 1];
}

export function formatDayHeading(isoDate: string, locale: Locale): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const day = Number(parts[2]);
  const month = Number(parts[1]);
  const wk = weekdayFull(weekdayFromIsoDate(isoDate), locale);
  return `${wk} ${day}/${month}`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function formatDateRange(dates: string[]): string {
  if (dates.length === 0) return '';
  const sorted = [...dates].sort();
  const first = sorted[0].split('-');
  const last = sorted[sorted.length - 1].split('-');
  if (sorted.length === 1) {
    return `${Number(first[2])}/${Number(first[1])}/${first[0]}`;
  }
  if (first[0] === last[0] && first[1] === last[1]) {
    return `${Number(first[2])}–${Number(last[2])}/${Number(first[1])}/${first[0]}`;
  }
  return `${Number(first[2])}/${Number(first[1])} – ${Number(last[2])}/${Number(last[1])}/${last[0]}`;
}

export function extractIsoDate(rfc3339: string): string {
  // Expected format YYYY-MM-DDTHH:MM:SS+07:00
  if (rfc3339.length >= 10 && rfc3339[4] === '-' && rfc3339[7] === '-') {
    return rfc3339.slice(0, 10);
  }
  const d = new Date(rfc3339);
  if (Number.isNaN(d.getTime())) return getVietnamTodayIso();
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export function extractHHMM(rfc3339: string): string {
  const m = rfc3339.match(/T(\d{2}:\d{2})/);
  if (m) return m[1];
  const d = new Date(rfc3339);
  if (Number.isNaN(d.getTime())) return '09:00';
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(11, 16);
}

export function buildVietnamRfc3339(isoDate: string, hhmm: string): string {
  const cleanTime = hhmm.length === 5 ? `${hhmm}:00` : hhmm;
  return `${isoDate}T${cleanTime}+07:00`;
}

export function diffMinutesRfc3339(startIso: string, endIso: string): number {
  const a = Date.parse(startIso);
  const b = Date.parse(endIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 60000);
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: Dict;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => loadLocale());

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    saveLocale(loc);
    document.documentElement.lang = loc;
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: Locale = prev === 'vi' ? 'en' : 'vi';
      saveLocale(next);
      document.documentElement.lang = next;
      return next;
    });
  }, []);

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t: DICTS[locale] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
