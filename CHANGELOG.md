## 3.60.0 — 2026-12-08

- **Tab "Hòa vốn theo ngày cài" (LTV report) thêm bộ chỉ số AdMob toàn-app:** mỗi quốc gia + Toàn app có thêm **eCPM, show rate, match rate, CTR** (CHỈ tab ngày). Đây là số AdMob theo **ngày lịch** (mọi user hoạt động hôm đó), khác bản chất cohort-theo-ngày-cài của các dòng P&L phía trên — nên chỉ hiện ở tab ngày (tab tuần gộp 7 ngày, eCPM mờ nghĩa). Tách theo từng quốc gia đang chọn **và** Toàn app.
- Backend (migration 0071): bảng `ltv_admob_daily` lưu **volume thô** (impressions/clicks/ad_requests/matched/earnings) theo ngày×nước; mọi tỉ số tính lúc đọc (Σvolume rồi mới chia — không trung bình tỉ lệ) qua RPC `ltv_admob_rows` (gate `ltv_can_view`). Edge function `ltv-050-sync` thêm `stepAdmob` nạp qua bdash `get_admob_metrics` (gộp cả 2 admob app id của 050). Dữ liệu đổ theo **cron LTV hằng ngày** (7 ngày gần nhất); backfill lịch sử cần một lần chạy cron có `date_from`.

## 3.59.0 — 2026-12-04

- **Thêm tab "Hòa vốn theo ngày cài"** (LTV report) — UI/UX **y hệt** tab "Hòa vốn theo quốc gia", chỉ khác cohort gom theo **từng ngày cài** thay vì gom 7 ngày. Rail bên trái liệt kê từng ngày (÷CPI cuối, cùng logic Toàn-app/TB-nước-chọn như tab tuần); bảng + 2 biểu đồ + bảng theo ngày tuổi giữ nguyên. Chọn quốc gia, chỉ số doanh thu, phí Play dùng chung.
- **Tái cấu trúc không đổi hành vi:** gộp `WeekView` thành `BreakevenView` nhận `cfg` (tuần/ngày) — một nguồn UI duy nhất cho cả hai tab. Backend: 2 RPC mới `ltv_day_rows` / `ltv_daystats_rows` (migration 0070) đọc thẳng bảng gốc theo `install_date`, **không dựng materialized view**, không đụng dữ liệu gốc.
- Kiểm parity trên DB (ngày cài 15/09): Toàn app 100,1% / US 212,7% — khớp đo tay.

## 3.58.0 — 2026-12-04

- **Rail tuần (LTV report · view Hòa vốn) đổi số theo lựa chọn quốc gia:** cột "÷CPI cuối" bên trái trước đây luôn là số **Toàn app**. Nay: nếu **"Toàn app" nằm trong các quốc gia đang chọn** → giữ số Toàn app; nếu **KHÔNG chọn Toàn app** → hiện **trung bình LTV÷CPI cuối của các quốc gia đang chọn** (bỏ qua nước thiếu CPI), và dòng phụ đổi "user" thành **tổng user các nước đang chọn**. Tiêu đề rail đổi "÷CPI cuối" ↔ "÷CPI TB" kèm tooltip. Mỗi nước fetch weekstats song song (`useQueries`), chỉ khi cần.
- Vì sao: người dùng muốn rail phản ánh đúng tệp quốc gia đang xem, không phải luôn Toàn app. Kiểm end-to-end tuần 08/09–14/09: 6 nước (MX 93 / BR 72 / IN 70 / US 123 / AR 84 / PH 63) → TB 84% (khớp đo trên DB), so với Toàn app 94%.

## 3.57.0 — 2026-12-04

- **LTV report mở cho role `ua`** (ngoài `ua_manager` + `admin`): chủ sản phẩm chốt 2026-12-04 "Cấp quyền để role UA, UA manager xem được". Route `/ltv` đổi gate từ `UA_MANAGER_ROLES` sang `UA_ROLES` (`App.tsx`); thêm **LTV report** vào nav của role `ua` (`Shell.tsx`). Cần migration DB **0069** (bộ role riêng cho `ltv_can_view()`) để RPC/RLS cho `ua` đọc — deploy sau khi migration đã apply.
- **KHÔNG mở** UA activity Report và Cron jobs cho `ua` — hai mục này soi hiệu quả từng người nên vẫn chỉ `ua_manager` + `admin` (giữ nguyên `ua_report_can_view()`/`cron_can_view()`, quyết định 0063). `admin`/`ua_manager` không đổi.

## 3.56.0 — 2026-12-03

- **UA activity Report — ô chọn khoảng ngày mới** thay cho hai ô ngày rời (`components/DateRangePicker.tsx`): một ô hiện "dd/mm/yyyy – dd/mm/yyyy", bấm mở bảng gồm cột **lối tắt** bên trái (Hôm nay · Hôm qua · 7 ngày qua · 7 ngày, tới hôm qua · Tuần này · Tuần trước · 30 ngày qua · Tháng này · Tháng trước) và lịch tháng bên phải, chân bảng có **Huỷ / Áp dụng**. Bấm một lối tắt là áp dụng ngay. Chọn tay: bấm ngày đầu rồi ngày cuối trên lịch (hoặc gõ vào ô Từ / Đến), báo cáo **chỉ tính lại khi bấm Áp dụng**. Dãy chip D0 … D-6 giữ nguyên.
- **Vì sao đổi:** với hai ô ngày cũ, người dùng chọn từ ngày → đến ngày mà báo cáo không tính lại (log máy chủ của phiên báo lỗi cho thấy sau khi mở trang không có yêu cầu nào được gửi thêm), và mỗi lần đổi một ô là một khoảng dở dang. Ô mới không dùng ô ngày gốc của trình duyệt và chỉ đổi khoảng ngày một lần, lúc Áp dụng.
- **Job `ua-creative-sync` lấy sẵn số Kho creative cho các lối tắt mới** (edge function `ua-creative-pipeline`): 7 ngày tới hôm qua + tuần này 3 giờ một lần, 30 ngày qua 6 giờ một lần (`long_every_hours`), tuần trước + tháng trước mỗi ngày một lần — bấm lối tắt là có số. Bản lưu của khoảng dài trên 14 ngày coi là "mới" trong 6 giờ thay vì 1 giờ (ZooKeeper tính khoảng dài mất cả phút).
- Khoảng tự chọn trên lịch mà chưa ai xem thì lần đầu vẫn phải chờ ZooKeeper tính (khoảng 10–70 giây, trang tự cập nhật); quá 31 ngày thì không có số Kho creative — chân bảng chọn ngày ghi rõ trước khi Áp dụng.

## 3.55.4 — 2026-12-02
- **LTV report — thêm dòng "DT từ organic (ước tính)"** vào bảng view 1 (dưới "Trong đó IAP"). = doanh thu × (user của tệp GA4 − cài trả phí Adjust) / user của tệp — làm rõ vì sao LTV÷CPI <100% vẫn có thể lãi (nguồn organic miễn chi phí). Kèm ghi chú giải thích.

## 3.55.3 — 2026-12-02
- **LTV report — thanh tuần cài rộng hơn.** Dòng phụ "Xd · N user" bị xô xuống hàng dưới; đặt `min-width` cho rail + `white-space:nowrap` ⇒ mỗi tuần gọn 1 dòng.

## 3.55.2 — 2026-12-02
- **LTV report — sửa view 1 không hiện dữ liệu.** RPC `ltv_meta` trả cột `week_start`, nhưng frontend đọc nhầm `.start` ⇒ tuần mặc định = undefined ⇒ bảng/biểu đồ "Hòa vốn theo quốc gia" trống + tiêu đề "Tuần NaN/NaN". Sửa type + tham chiếu dùng `week_start`.
- **Đổi sang tông tối khớp af-console.** Trang LTV trước đây ép màu sáng (đảo tông với app). Thêm override `@media (prefers-color-scheme: dark)` cho toàn bộ bảng/biểu đồ/picker (nền, chữ, đường kẻ, pill, cột "Toàn app"…), khớp dark mode hệ thống như phần còn lại của console.
- **Dùng hết chiều ngang.** Route `/ltv` bỏ `max-w-[1400px]` của Shell ⇒ không còn khoảng trắng 2 bên bóp nhỏ khung làm việc (trang khác không đổi).

## 3.55.1 — 2026-12-02
- **LTV report — sửa công thức view 3 (Đóng góp theo cohort)** theo xác nhận GA4 của ops 050: `revenue` = GA4 totalRevenue = TỔNG (mua + quảng cáo), `ad_revenue` = totalAdRevenue. Trước đây view 3 tính Tổng = `ad_revenue + revenue*(1-phí)` ⇒ **đếm TRÙNG quảng cáo**. Nay phần mua = `revenue - ad_revenue` (nhất quán view 1/2): Tổng = ad + (rev-ad)*(1-phí) = rev khi phí 0; Mua (IAP) = (rev-ad)*(1-phí); Quảng cáo = ad. View 1/2 vốn đã đúng (không đổi).
- **Ghi chú giới hạn trên view 3:** “Thu hôm nay” và nhóm “Cũ hơn” CHƯA gồm user cài **trước 2026-06-02** (tệp đầu tiên) — nhóm này vẫn sinh tiền (~27% doanh thu tháng 11/2026) nên hai số đó thấp hơn thực tế. Hiện rõ trên màn.
- Nhãn: “Người mới (GA4)” → **“Số user của tệp (GA4)”** (tránh UA hiểu nhầm new-vs-returning); sắp xếp sidebar đổi theo.

## 3.55.0 — 2026-12-02
- **Trang "LTV report" (app 050 GBA Emulator)** — productionize tool local LTV Report lên af-console. Menu **LTV report** (icon xu hướng) chỉ **ua_manager + admin** thấy; route `/ltv` gate `UA_MANAGER_ROLES` (RLS + RPC chặn thật). Ba view đã chốt với chủ sản phẩm, port nguyên từ `LTV Report/index.html`: (1) **Hòa vốn theo quốc gia** (thanh tuần cài trái thu/mở · bảng chỉ số × nước · 2 biểu đồ LTV÷CPI [vạch 100%] & LTV$ · bảng ÷CPI theo từng ngày tuổi), (2) **So sánh tuần cài** (LTV/÷CPI cùng mốc tuổi D1/7/15/30/45/60/90 qua các tuần, nhiều nước), (3) **Đóng góp theo cohort** (doanh thu ngày D theo tuổi cohort, cộng dồn ÷ chi của chính ngày đó, headline hòa vốn-trong-ngày). Bộ chọn quốc gia = sidebar phải cố định (tìm + sắp xếp + đa chọn + Top 8). Phí Play mặc định 28% (chỉ trừ IAP). Chỉ số doanh thu Tổng/QC/Mua. Dữ liệu qua RPC `ltv_meta`/`ltv_rows`/`ltv_weekstats_rows`/`ltv_contrib_rows` đọc materialized view `mv_ltv` (migration AF 0066+0067).
- **Edge function `ltv-050-sync`** (`supabase/functions/`) — cron collector hằng ngày: GA4 Data API (service-account JWT RS256 bằng WebCrypto) + Adjust Report Service (chi theo nước) + bdash (chi toàn app, dự phòng) → nạp Supabase, ghi run-log vào `cron_runs`. Hiện trên trang **Cron jobs** như mọi job khác (job `ltv-050-sync` + `ltv-050-refresh`). Secret (GA4 SA JSON, Adjust token) trong Supabase Vault.
- Số liệu **đối chiếu khớp bản local** (parity v_ltv ↔ DuckDB: new_users/cost/paid/cum_ad/cum_purchase/ltv/ltv_cpi trùng từng số). Chưa tự đăng nhập bằng tài khoản ua_manager để bấm thử bản production (gate đăng nhập dùng tài khoản thật).

# Changelog — af-console (AFC)

Version của AFC đồng bộ theo version framework AF (bắt đầu gắn từ 3.8.0).
Luật release note (theo `app-factory/RELEASE.md`): chỉ THÊM mục mới, không sửa/đổi tên mục cũ.

## 3.54.0 — 2026-11-25

- **UA activity Report — bảng Tổng quan bố cục mới** (chủ sản phẩm duyệt mock-up): mỗi con số một cột riêng có tiêu đề, gom dưới ba nhóm. **Hoạt động trong kỳ**: Workload 14 ngày · Creative lên · Thao tác. **App tập trung**: mỗi app một dòng kèm % creative, phần còn lại ghi "+N app khác". **Kết quả quảng cáo**: Đã chi · Avg ROAS · Win. Bản cũ gộp "tên app + số creative · số thao tác" vào một ô và "chấm xanh + ROAS QC + chi" vào ô kia nên khó đọc. Mọi cột sắp xếp được.
- **Cột "Win" ghi số creative win** trong ô xanh nhỏ (không có thì gạch) ở Tổng quan, tab Kết quả, Phân bổ → Theo app và bảng Theo app của trang từng UA — thay cho chấm xanh không chú thích của 3.53.1. Rê chuột vào ô để xem "x creative win trong y creative đã chi ≥ $10". Cột "Chi" đổi tên thành "Đã chi".
- **`DataTable` có tiêu đề nhóm cột**: cột khai `group` thì các cột liền nhau cùng nhóm chung một dòng tiêu đề phía trên; tên nhóm đi kèm tên cột trong nút "Cột" và trong file CSV.

## 3.53.3 — 2026-11-25

- Không đổi gì so với 3.53.2. Số phiên bản nhảy thêm một bậc vì script phát hành bị chạy hai lần: lần đầu đã bump + tag `v3.53.2` ở local rồi báo lỗi ở bước sau, lần chạy lại bump tiếp lên `v3.53.3` và push cả hai tag. Hai tag trỏ vào cùng một nội dung; bản đang chạy trên production là 3.53.3.

## 3.53.2 — 2026-11-25

- **UA activity Report — nhãn "Avg ROAS"** thay cho "ROAS QC" / "ROAS quảng cáo" ở mọi chỗ hiện ROAS GỘP của một người hoặc cả đội (Tổng quan, tab Kết quả, ô số đầu trang, trang từng UA). Con số này là tổng doanh thu Adjust / tổng chi của mọi app người đó có creative chạy trong kỳ — không phải ROAS của app tốt nhất — nên app chi nhiều kéo nó về phía mình; tên mới để khỏi hiểu nhầm. Cách tính không đổi. ROAS của một app hay một creative thì ghi "ROAS".
- **Trang từng UA thêm bảng "Theo app"**: mỗi app người đó có creative chạy trong kỳ một dòng — creative mới, đang chạy, đã chi, doanh thu Adjust, ROAS (chấm xanh khi app có creative win); dòng Tổng là Avg ROAS ở ô số đầu trang. Hai cột "Chi ≥ $10" và "Win" ẩn sẵn. Sắp xếp, chọn cột, tải CSV như mọi bảng.

## 3.53.1 — 2026-11-25

- **UA activity Report — chấm xanh thay số win ở mọi màn** (chủ sản phẩm chốt sau khi dùng thử): tab **Kết quả**, **Phân bổ → Theo app** và **trang từng UA** không còn viết "x win / y chi ≥ $10". Người / app có creative win trong kỳ thì có một chấm xanh nhỏ cạnh ROAS quảng cáo; số win hiện khi rê chuột. Hai cột "Chi ≥ $10" và "Win / chi ≥ $10" vẫn còn, ẩn sẵn — bật trong nút "Cột"; file CSV và MCP không đổi.
- Ô số thứ ba ở đầu trang (cả đội và từng UA) đổi từ "Win / chi ≥ $10" thành **Chi quảng cáo** (chi của creative trong kỳ, kèm doanh thu Adjust).
- Sửa lỗi: ở tab Phân bổ, đổi giữa "Theo người" và "Theo app" làm bảng sau dùng lại lựa chọn cột của bảng trước (cột ẩn sẵn bị hiện ra). Hai bảng giờ giữ lựa chọn riêng.
- `Stat` (components/ui) nhận `value` là nội dung bất kỳ thay vì chỉ chuỗi / số.

## 3.53.0 — 2026-11-25

Thiết kế mới của **UA activity Report** (chủ sản phẩm duyệt mock-up 2026-11-25) + đưa **Kho creative của ZooKeeper** vào AFC. Bản 3.52.0 bên dưới chưa phát hành riêng — đi chung trong bản này.

- **8 tab thay cho 6**: `Tổng quan` · `Workload` · `Phân bổ` · `Kết quả` · `Từng UA` · `Nhật ký` · `Tiền theo app` (Scorecard / Theo app / Theo ngày cũ, đổi bằng nút "Theo người · Theo app · Theo ngày") · `Thiết lập` (Gán app + Mapping người). Tab, người và ngày đang xem nằm trên URL (`?tab=…&p=…&day=…`) nên gửi link được và nút Back chạy đúng.
- **Tổng quan**: mỗi người một dòng — dải Workload 14 ngày, app tập trung, kết quả creative (ROAS quảng cáo + chi; **chấm xanh nhỏ** khi có creative win trong kỳ, số chi tiết hiện khi rê chuột).
- **Workload**: 8 tuần gần nhất, mỗi ô một ngày, đậm dần theo số hoạt động (creative lên + thao tác campaign). Ngày không có hoạt động ghi nhận là ô xám. Không đếm "x/y ngày".
- **Phân bổ**: loại hoạt động của từng người (Lên creative · Tạo campaign · Bật / tắt · Chỉnh ngân sách · Chỉnh khác) và app tập trung theo creative mới; nút đổi sang **Theo app** (mỗi app: ai tham gia, creative mới, đang chạy, win, chi, ROAS quảng cáo).
- **Kết quả**: creative mới → chi ≥ $10 → win, chi và ROAS quảng cáo theo người, dòng "Cả đội". Số khớp màn Kho creative của ZooKeeper cho cùng khoảng ngày; ngưỡng $10 và ROAS 100% là ngưỡng Win đang cài bên ZooKeeper (trang đọc ngưỡng từ đó, không tự đặt).
- **Trang riêng từng UA** (bấm tên ở bất kỳ màn nào, hoặc tab Từng UA): 4 ô số của kỳ, **biểu đồ lịch hoạt động** kiểu contribution của GitHub (từ tháng 8/2026, tối đa một năm; bấm một ô để mở creative lên + thao tác của ngày đó), loại hoạt động, app tập trung, danh sách creative mới kèm chi / ROAS / trạng thái, và nhật ký thao tác của riêng người đó.
- **Giọng chữ trung tính**: tên màn / cột là danh từ (Workload, Phân bổ, Kết quả, Loại hoạt động, App tập trung); không có câu hỏi về con người, không nêu tên kèm nhận xét, không tô đỏ ngày trống.
- **Cấp thao tác mặc định đổi từ "Cấp campaign" sang "Mọi cấp"** (bật / tắt ở cấp ad cũng là việc đã làm); vẫn đổi được ở ô chọn đầu trang.
- **Edge function mới `ua-creative-pipeline`** + bảng đệm `ua_creative_cache`: ZooKeeper tính Kho creative chậm theo độ dài khoảng ngày (1 ngày ≈ 6 s, 7 ngày ≈ 23 s, 31 ngày ≈ 71 s) và cộng số từng ngày không ra số của cả khoảng, nên function hỏi đúng khoảng được yêu cầu, lưu nguyên kết quả, trả bản đã lưu cho lần sau. Khoảng chưa có sẵn: trang hiện "đang lấy, khoảng N giây" và tự cập nhật. Tối đa 31 ngày một lần (giới hạn của ZooKeeper).
- **Cron job mới `ua-creative-sync`** (phút 20 mỗi giờ, hiện ở trang Cron jobs): lấy sẵn 7 ngày gần nhất + hôm nay mỗi giờ; D-1, D-2, tháng này 3 giờ một lần; D-3 … D-6 mỗi ngày một lần — các chip ngày mở ra là có số. Đồng thời cập nhật số creative lên theo ngày × người (nguồn của Workload và biểu đồ lịch).
- **Gán app**: thêm cột **Người lên creative** (theo Kho creative) bên cạnh Người thao tác — gợi ý ai đang thực chạy app. Chỉ có ở app khớp được tên giữa ZooKeeper và BBL Dashboard.
- **MCP `afc`** thêm 3 tool: `ua_workload` (creative lên + thao tác theo ngày của từng người), `ua_creatives` (số Kho creative theo người hoặc app), `ua_creative_items` (creative mới của một người).
- **Đã nạp lại lịch sử**: creative lên từ 09/08/2026 và nhật ký thao tác từ 01/08/2026 (trước đó AFC chỉ có từ 02/11).
- DB: migration AF **0065** (`ua_creative_uploads_daily`, `ua_zk_users`, `ua_creative_cache`, view `v_ua_creative_uploads`, RPC `ua_activity_calendar`, `ua_report_summary` thêm `action_type` + `uploads[]`, cron job `ua-creative-sync`).
- Code: `routes/ua/{shared,Activity,PersonPage,ActionLog}.tsx` (mới; Nhật ký tách khỏi `UaReport.tsx` để trang từng UA dùng lại), `supabase/functions/ua-creative-pipeline`. Không thêm dependency.
- **Giới hạn cần biết:** chỉ thấy việc đi qua ZooKeeper (sửa thẳng trong Ads Manager / Google Ads, thời gian dựng video không hiện); tên app ở các màn creative theo ZooKeeper, app trùng tên nhiều package (vd "GBA Emulator") không gắn được icon; tài khoản ZooKeeper chưa khai ở Mapping người hiện bằng email ở tab Kết quả.

## 3.52.0 — 2026-11-25

- **Tab "Gán app"** trong UA activity Report: gán thẳng app cho người ngay trên web, không phải sửa tag bên BBL Dashboard. Mỗi app một ô chọn ở cột **Chủ app**; gán tay được ưu tiên hơn tag, chọn lại dòng đầu ("Theo tag: …" / "Chưa gán") để bỏ gán tay. Có hiệu lực cho cả dữ liệu cũ. Cột **Nguồn gán** ghi rõ `gán tay` / `theo tag` / `chưa có chủ`; cột Người thao tác cho biết ai đang thực sự chạy app để chọn chủ. Dòng cảnh báo đầu tab đếm số app **đang có tiền mà chưa có chủ** trong khoảng ngày đang xem, kèm nút lọc nhanh. Lọc theo tên / package / mã app / tag, theo trạng thái gán, theo chủ app; mặc định chỉ hiện app có số trong khoảng ngày (bỏ tick để gán trước cho app chưa phát sinh tiền). Chỉ **admin** gán được; UA Manager xem.
- **Dòng "Tổng" ở chân bảng** Scorecard, Theo app, Theo ngày và Gán app: cộng đúng các dòng đang hiện (sau khi lọc), đứng yên khi sắp xếp, có trong file CSV. Ở Scorecard dòng Tổng gồm cả phần "chưa gán người" nên khớp các ô số đầu trang. `DataTable` thêm prop `totalRow` và `totalCell` của cột.
- **ROAS để trống khi chi ads dưới $1** trong khoảng đang xem. App không chạy ads chỉ có vài chục cent phí nên phép chia ra hàng nghìn % — con số không nói gì về hiệu quả ads. Công thức khi có chi ads không đổi (doanh thu / (chi ads + phí)); số tổng không bị ảnh hưởng.
- Tab Theo app: chủ app gán tay có ghi chú "gán tay". Dòng tiền chưa có chủ đổi tên thành "Chưa gán người (app chưa có chủ)". Xoá một người ở Mapping người thì các app đã gán tay cho người đó cũng bỏ gán.
- **MCP `afc`** (edge function `afc-mcp`): `ua_money` với `group_by=app` trả thêm `owner_source`; `roas_pct` = null khi chi ads dưới $1 — khớp web. Chủ app trong mọi tool `ua_*` tự theo gán tay.
- DB: migration AF **0064** (`ua_app_owners`, view `v_ua_app_owner`, `ua_report_summary` trả `owner_source` + `tag_owner_key`).
- **Chưa có:** gán nhiều app một lần.

## 3.51.0 — 2026-11-20

- **Role mới `UA Manager`** (`ua_manager`): có mọi quyền của `ua` (Evaluations, So sánh) và **xem** được UA activity Report + Cron jobs. Chỉ xem: sửa cấu hình cron, chạy tay và sửa mapping người vẫn chỉ admin. Role `ua` thường **không** xem được hai trang này (báo cáo soi hiệu quả từng người). Gán role ở trang Users.
- **Trang UA activity Report** (`/ua-report`, chỉ role `ua_manager` + `admin`; RLS chặn dữ liệu, `RequireRoles` chặn route): ai thao tác gì trên campaign (từ ZooKeeper) và app của ai ra bao nhiêu tiền (từ BBL Dashboard). Chọn khoảng ngày + cấp (campaign / ad / mọi cấp); 4 ô tổng (thao tác, doanh thu, lãi, ROAS) và 5 tab: **Scorecard** (theo người — thêm/update, tiền của app họ sở hữu, lãi trên mỗi thao tác; bấm một dòng để xem theo ngày và theo app), **Theo app**, **Theo ngày** (kèm heatmap nhịp độ người × ngày), **Nhật ký** (từng thao tác, lọc theo người / loại / nguồn / tên), **Mapping người** (email ZooKeeper ↔ tag BBL Dashboard — admin sửa trên web, có hiệu lực cho cả dữ liệu cũ).
- **Chip chọn nhanh ngày** (cùng kiểu BBL Dashboard): `D0` (hôm nay), `D-1` … `D-6` — mỗi chip một ngày; `7 ngày qua` gộp cả 7 ngày; `Tháng này` từ ngày 1 tới hôm nay. Vẫn chọn được khoảng tuỳ ý bằng hai ô ngày. Ngày theo giờ Việt Nam.
- **Hai khung gán, không trộn:** thao tác gán theo người đã thao tác; tiền gán theo chủ sở hữu app. Doanh thu = AdMob + MAX + IAP + nhập tay; lãi = doanh thu − chi ads − phí; ROAS = doanh thu / (chi ads + phí) — khớp cách tính của BBL Dashboard.
- **Trang Cron jobs** (`/cron-jobs`; UA Manager + admin xem, chỉ admin sửa và chạy): sửa lịch (chọn giờ Việt Nam hoặc gõ cron UTC), tham số JSON, bật/tắt; nút "Chạy ngay" và "chạy với input riêng" (vd nạp lại một khoảng ngày); lịch sử chạy tự làm mới khi có lần chạy dở; bấm một lần chạy để xem input, từng bước kèm thời gian, output và lỗi.
- **Nhãn "số tiền chưa chốt"**: số BBL Dashboard của D0 đổi liên tục, D-1/D-2 còn được cập nhật, từ D-3 mới ổn định. Trang ghi rõ: dòng cảnh báo khi khoảng đang xem có ngày chưa chốt, ô Lãi ghi "gồm N ngày chưa chốt", tab Theo ngày có cột trạng thái (đang chạy / còn có thể đổi / đã ổn định), chip ngày có ghi trong tooltip.
- **Job chạy mỗi giờ, lấy tiền theo 3 tầng** khớp nhịp đó: D0 mỗi lần chạy · D-1, D-2 mỗi 3 giờ · ngày cũ hơn rà lại mỗi 30 ngày (lùi 62 ngày). Job tự chọn tầng theo lịch sử `cron_runs` nên lần chạy lỗi thì lần sau tự làm thay; mọi con số chỉnh được ở tham số job. Trang Cron jobs có ô chọn "Mỗi giờ / Mỗi ngày", diễn giải lịch bằng lời, và cột "Vào → ra" ghi tầng của từng lần chạy.
- **Edge function `ua-report-sync`**: job (pg_cron → pg_net) kéo nhật ký thao tác zk + tiền theo ngày × app × account và danh mục app từ bdash. **Chỉ thêm, không ghi đè**: thao tác khoá theo id của zk; số tiền lưu dạng bản chụp (chỉ thêm dòng khi giá trị đổi). Tự đối soát tổng với bdash trước khi ghi. Token zk/bdash nằm trong Supabase Vault.
- **Edge function `afc-mcp`**: MCP server chỉ đọc để Claude client truy vấn AFC — `ua_scorecard`, `ua_activity`, `ua_money`, `ua_action_log`, `ua_people`, `ua_sync_status`, `afc_list_apps`, và `cron_list_jobs` / `cron_list_runs` / `cron_get_run`. Xác thực bằng token `afc_…` (DB chỉ lưu sha256), cấp qua RPC `mcp_token_create`; token mang role: `ua` chỉ gọi được `afc_list_apps`, `ua_manager` và `admin` gọi được tất cả.
- **`DataTable` — bảng dùng chung có sắp xếp + chọn cột** (`components/DataTable.tsx`), cùng kiểu Daily Widget của BBL Dashboard: bấm tiêu đề cột để sắp xếp (giá trị trống luôn nằm cuối); nút "Cột (n/m)" để ẩn/hiện từng cột, đẩy lên/xuống đổi thứ tự, "Mặc định" trả về ban đầu; nút "Tải CSV" xuất đúng cột đang hiện. Lựa chọn lưu ở localStorage theo từng bảng. Bảng phân trang (Nhật ký) thì server sắp xếp. Đã áp cho cả 5 bảng của UA activity Report; các cột tiền có thêm Chi ads / Phí / Installs / CPI (ẩn sẵn, bật trong "Cột"). Trang khác của AFC chưa chuyển sang `DataTable`.
- **Icon app** ở tab Theo app, Nhật ký và phần chi tiết từng người — lấy `icon_url` từ BBL Dashboard (đa số app UA không có trong bảng `apps` nên không dùng được icon của AFC); không có icon thì hiện ô chữ cái đầu.
- DB: migration AF **0058** (`cron_jobs`, `cron_runs`, `ua_*`, `mcp_tokens`, bật `pg_cron`) + **0059** (doanh thu/chi phí nhập tay) + **0060** (`ua_apps.icon_url`, `platform`; job đổi bước 3 từ `get_tags` sang `list_apps`) + **0061** (lịch mỗi giờ + tham số 3 tầng) + **0062**, **0063** (role `ua_manager`; quyền xem gom vào `ua_report_can_view()` / `cron_can_view()`).
- Code mới: `routes/UaReport.tsx`, `routes/CronJobs.tsx`, `components/DataTable.tsx`, `lib/uaReport.ts`, `lib/cron.ts`, `supabase/functions/{ua-report-sync,afc-mcp}`; Shell thêm 2 mục nav (icon Activity, CalendarClock); App thêm 2 route. Không thêm dependency.
- **Chưa có:** màn quản lý MCP token trên web (hiện cấp bằng RPC); ô nhập Discord webhook báo lỗi cron (đặt secret `afc_cron_discord_webhook` trong Vault thì job lỗi sẽ tự báo).

## 3.50.1 — 2026-10-30

- **Cột Partner trên `/apps`**: hiển thị partner của mỗi app (từ `extra.partner_code` → tên partner).
- **Filter Partner** trên `/apps`: dropdown lọc theo partner (tất cả / BBL / ICT / chưa gán).

## 3.50.0 — 2026-10-30

- **Trang Partners** (`/partners`, admin-only): CRUD bảng `partners` (migration 0056) — danh sách, tạo/sửa/xoá partner.
- **Tiptap WYSIWYG editor** cho `description_html`: bold/italic, list, heading, chèn ảnh URL, link. Dependencies mới: `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-link`, `@tiptap/pm` (2.11.5).
- **Rules editor** theo lệnh (`global`/`make`/`aso`/`ads`/`adsHost`): key-value pairs, tiêm mặc định vào CLI khi `--partner=<code>`.
- queries.ts: `PartnerRow`, `PartnerInput`, `partnersList`, `createPartner`, `updatePartner`, `deletePartner`, `allocPartnerCode`.
- Shell: nav item "Partners" (icon Handshake) cho admin.


## 3.49.1 — 2026-10-23

- **Icon app: SOURCE CODE là nguồn sự thật.** `AppIcon` đổi thứ tự ưu tiên: (1) icon trích từ launcher icon trong repo
  (`extra.icon_storage_key`, AF `tools/scan_icons.py` quét kho generated/ hoặc clone GitHub, bucket private, admin đọc qua
  signed URL) → (2) icon Play (`extra.icon_url`) → (3) blueprint → (4) chữ cái đầu. Package cũng do máy quét đọc từ
  `applicationId` trong gradle (mọi module, fallback manifest) — AF v6.19.2.

## 3.49.0 — 2026-10-23

- **Nút "Đồng bộ" trên trang quản lý app** (`/manage-apps`: nút ⟳ từng hàng ở cột Metadata + nút "Đồng bộ N" ở header cho
  mọi app đang hiện; `/manage-apps/:id`: thanh "Đồng bộ Play / dashboard" trên đầu trang). Gọi **Edge Function `app-sync`**
  (`supabase/functions/app-sync/index.ts`, admin-only qua RPC `is_admin`, ghi bằng service role): mỗi app lấy package (cột
  `package_name` hoặc suy từ `extra.store_url`) → existence-check Play Store (200 = live, 404 = chưa) → `go_live`/`go_live_at` +
  `integration.go_live` → icon `og:image` + tên listing + link store vào `extra.icon_url/play_title/store_url` → `extra.dashboard_url`
  theo công thức `https://dashboard.stemlabs.site/apps/<package>` (chỉ khi chưa có). Tối đa 60 app mỗi lời gọi, client chia lô 40,
  3 app song song để tránh Play rate-limit. Kết quả hiện ngay dưới thanh công cụ (số app, số live, số bỏ qua vì không có package).
- `queries.syncApps(ids)` + type `SyncResult`.

## 3.48.1 — 2026-10-23

- **Trang "Sửa metadata app" theo cột C của sheet đánh dấu (x / r / e)**: còn **52 trường** — 23 ô sửa (team, ẩn, family_code,
  5 URL legal, AdMob/Adjust/Facebook/Discord, email chủ Firebase, file google-services PROD, 4 trường keystore, go_live, dashboard,
  store), 29 ô chỉ đọc (tên trên máy/store, package, platform, created_at, src/mode/v, af_version, github, aso, legal, cicd, 7 trường
  ads, Firebase DEV, sheet + bảng placement kịch bản ads, code_base, email/org/platform của store). Bỏ 27 trường khỏi trang (id,
  app_code, name, app_codes, source_kind, store_id, family_role/seq/variant_spec, scanned_dir/branch_count/checked_at, legal_repo/
  legal_source/landing, ads.adsMode/branch/host*/lock_missing/versions_seen, google_services.prod.project_id/mobilesdk/updated_at) —
  DB vẫn giữ, chỉ không hiện trên trang. `app.go_live` thành ô sửa (checkbox).

## 3.48.0 — 2026-10-23

- **Trang "Sửa metadata app" dựng lại theo spec chủ sản phẩm** (sheet `APP_METADATA_FIELDS_TABLE`, AF v6.19.0 `docs/app_metadata/`):
  `src/lib/appMetaFields.ts` khai 88 trường / 8 nhóm (Danh tính · Build make.sh · Legal & landing · Tích hợp & liên kết · Ads · Firebase ·
  Ký release · Store) với `mode` edit/readonly và nơi lưu (`col` / `extra` / `integration` / `legal_urls` / `store`). Component mới
  `src/components/EditAppMeta.tsx` render theo spec: 45 ô sửa, 43 ô chỉ đọc (kịch bản ads hiện bảng placement, versions_seen/variant_spec
  hiện JSON), ô trống đọc dự phòng từ `integration.*` do integration-scan ghi và ghi rõ nguồn; chỉ lưu **trường đã đổi**.
- `queries.saveAppMeta`: cột thật + deep-merge vào `extra` / `integration` / `legal_urls` (không đụng khoá khác) + gán store theo
  `store_code` (tra `v_stores`). `storeOptionsFull` (id/support_email/extra). `appsWithRuns` select thêm `legal_urls,store_id`.
- types: `AppIntegration` thêm make/code_base/attribution/admob_app_id/google_services/signing/ads_script/discord/name_on_phone;
  `AppRow` thêm `store_id`, `legal_urls`, `extra` nhận khoá lồng nhau.
- Bỏ modal cũ `EditMetaModal` (9 ô: package/team/ẩn + github/store_url/dashboard/discord_channel/source_url/source_desc). Các khoá
  `extra` cũ vẫn giữ trong DB; `github`/`dashboard_url` tiếp tục dùng, `source_url`/`discord_channel` thay bằng `make.src`/`discord.*`.

## 3.47.2 — 2026-10-18

- **Evaluations: nhãn "Mức" theo EVIDENCE THẬT, không theo `install_status`** — trước đây badge "Đầy đủ"/"Chỉ store" ở trang list chỉ dựa `latest_install_status === 'installed'`, nên **mọi app cài được đều hiện "Đầy đủ"** kể cả app chỉ có manifest-census hoặc rỗng hoàn toàn. Nay badge 4 mức theo evidence tốt nhất qua MỌI phiên: **Đầy đủ** (có ảnh màn `screenshot`) · **Chỉ store** (chỉ `store_screenshot`) · **Census** (chỉ manifest/icon) · **Rỗng** (không evidence).
- Bộ lọc "Mức" đổi sang 4 checkbox tương ứng, **mặc định BẬT hết** (trước đây mặc định chỉ hiện "Đầy đủ") để thấy đúng trạng thái mọi app.
- queries: thêm `competitorScopes()` + type `EvalScope` (gom evidence theo competitor, phân loại full_device/store_only/census/empty). Khớp với default-phiên-có-ảnh ở trang chi tiết (3.47.1).

## 3.47.1 — 2026-10-18

- **Fix: trang Evaluations không hiện ảnh màn** — trang chi tiết mặc định chọn phiên đánh giá MỚI NHẤT (`sessions[0]`, sắp `evaluated_at` desc), nhưng phiên mới nhất của mọi đối thủ là loại monetization-census (`apk_file`) hoặc store_only → 0 evidence `kind='screenshot'` ⇒ mục "Ảnh THẬT các màn" luôn trống dù ảnh vẫn còn trong bucket, chỉ gắn ở phiên CŨ hơn. Nay mặc định chọn phiên MỚI NHẤT CÓ ảnh (fallback `sessions[0]`); session picker vẫn chuyển tay được.
- queries: thêm `competitorSessionsWithScreenshots(sessionIds)` — một query nhẹ trả tập session có `kind='screenshot'`. Không phải lỗi Storage/RLS (migration RBAC 0047 vẫn `.pending`).
- **Evaluations: 2 tab mới cho dữ liệu reverse.sh** — **Remote Config** (project/template/param + delta shipped→live + ad unit map + bảng tham số, giá trị LIVE từ Firebase RC) và **API** (có/không REST backend + verdict + dịch vụ backend + kiến trúc + billing/IAP + permission đáng chú ý). Dữ liệu từ `extra.remote_config` / `extra.api`; tab hiện Empty khi phiên không có.
- **Tab Kiếm tiền: "Ad inventory — từ Remote Config (reverse.sh)"** — bảng unit production thật (type/key/unit id/khi hiện/status) bóc từ `monetization.placements`. Nhãn scope thêm `reverse` ("Reverse — ads/API/RC").

## 3.47.0 — 2026-10-13

- **Manage-apps: form sửa TOÀN BỘ metadata** (modal lớn, thay modal 3-field) — `package_name`/`team`/`is_hidden` + `extra`: `github`/`store_url`/`dashboard_url`/`discord_channel`/`source_url`/`source_desc`. Thêm `setAppFull` (gộp update cột apps + merge extra, RLS admin).
- **Cột "Nguồn"** = tick xanh (GitBranch/Check) khi có `extra.source_url`/`source_desc` (click mở src), `—` khi trống. Thay render `source_kind` cũ (vẫn xem được ở AppDetail).
- **Search + filter theo TỪNG CỘT**: nút "Lọc cột" bật hàng filter dưới header — text (contains) cho code/app/family/package/nguồn; select (enum) cho platform/team/go-live/funnel/host-ads/aso/legal/landing/ẩn; nút "Xoá lọc". `Table` nhận prop `filterRow`; lọc client-side AND với global search.
- types: `extra` thêm `source_url`/`source_desc`/`github`.

## 3.46.0 — 2026-10-13

- **Manage-apps: 4 nâng cấp** — (1) nút **Cột** (⚙) quản lý show/hide + đổi thứ tự cột (lưu `localStorage` `manage-apps-columns`); (2) cột **Go-live** = icon mũi tên xanh (đã go-live) / xám (chưa) từ `apps.go_live`, click mở Play nếu có `store_url`; (3) cột **Dashboard** = link tới `dashboard.stemlabs.site/apps/<pkg>` khi `extra.dashboard_url` có (seed sẵn cho app có trên bdash); (4) cột **Metadata** = hiển thị Discord channel + nút ✏️ mở modal sửa `discord_channel` / Play Store link (`store_url`) / dashboard link (`extra`). Bỏ ô "Store (golive)" cũ (gộp vào modal).
- queries: `appsWithRuns` select thêm `go_live`; thêm `setAppMeta` (merge vào `extra`, RLS admin). Types: `AppRow.go_live` + `extra.discord_channel`/`dashboard_url`. Bảng refactor sang columns-config.
- Đồng bộ AF **v5.99.0** (migration 0054: `apps.cicd_integrated` + `go_live` + `go_live_at`; `af_db golive-scan`).

## 3.45.0 — 2026-10-12

- **Stores: cột "Kết nối" (connection_type)** — hiển thị cách kết nối store cho tự động hoá Play/Firebase: badge **GenLogin** (kèm `#profile_id` + proxy host:port đọc từ `extra.genlogin`) · **VPS** · `—` khi chưa cấu hình. Form thêm/sửa store thêm select `connection_type` (chi tiết GenLogin vẫn nạp qua `af_db`, không nhập ở UI).
- Types: `StoreRow`/`StoreInput` thêm `connection_type`. Đồng bộ AF v5.96.0 (migration 0052/0053: cột `stores.connection_type` + phơi qua `v_stores`; 11 store gắn profile GenLogin).

## 3.44.0 — 2026-10-01

- **Đổi tên "Competitors" → "Evaluations"** (nav + tiêu đề + breadcrumb). Route `/evaluations` (+ `/evaluations/:package`); `/competitors*` redirect sang route mới (giữ link cũ). Bảng DB giữ nguyên tên `competitors*` (chỉ đổi nhãn hiển thị) — nay gom cả app đối thủ LẪN app của chúng ta.
- **App của chúng ta + "Đề xuất cải tiến":** eval có tag `own-app` (hoặc `summary.own_app`) hiện badge **"★ App của chúng ta"**; trang chi tiết thêm mục **"🚀 Đề xuất cải tiến"** render `summary.improvements` (nhóm theo Tính năng / UI-UX / Nội dung / Monetization & Vận hành, chip ưu tiên Cao/Vừa/Thấp). Ẩn khi không có.
- Types: thêm `Improvement` + `CompetitorSummary` (own_app?/improvements?). Đồng bộ với AF v5.79.x (evaluate.sh/ev — eval iOS: Chimomo id6747741618 là eval `own-app` đầu tiên).

## 3.43.0 — 2026-09-27

- Competitor detail: **tab ASO mới** (cạnh Kiếm tiền) — ASO scorecard (tiêu đề/mô tả/ảnh store/video/điểm/lượt đánh giá/độ mới), metadata niêm yết Play, **từ khoá nổi bật** (mật độ mô tả), điểm & phân bố sao (histogram), What's New, và tài sản marketing (ảnh store).
- Backend: ae_push lưu thêm field ASO (title/summary/description/screenshots/video/headerImage) vào listing (AF v5.78.x).

## 3.42.1 — 2026-09-27

- Competitor detail: thêm **tab UI/UX** (cạnh Tính năng) — scorecard đầy đủ: UX tổng + từng chiều (thẻ có điểm/thanh/ghi chú), nguồn chấm (device_observed / stored).

## 3.42.0 — 2026-09-27

- **UI/UX scorecard** (8 chiều cố định 0–5: thẩm mỹ · bố cục · điều hướng · tương tác/motion · nhất quán · dễ đọc · onboarding · ít-ma-sát).
- Competitor detail (Tổng quan): thẻ **UI/UX scorecard** với thanh từng chiều + tổng; ô ⓘ ghi chú, chiều 'ít ma sát' 5=mượt.
- So sánh (/compare): thêm mục **④′ UI/UX scorecard** — ma trận chiều × app + xếp hạng UX tổng (ô ≤2 đỏ, ≥4 xanh, hover xem note).
- Backend: `summary.ux` (extra.ux) + tiêu chí **F2** trong checklist ae.sh (AF v5.78.0).

## 3.41.2 — 2026-09-26

- Trang So sánh: tên app + eval_id (bảng ① và header ma trận) giờ **bấm được → mở thẳng chi tiết đánh giá** của app đó (`/competitors/<package>`), thêm dấu ↗.

## 3.41.1 — 2026-09-26

- Trang So sánh: app đánh giá bằng **ae.sh cũ** (chưa có feature matrix) hiện caveat rõ (cột feature `?` — vẫn dùng được định vị/monet/pain), không còn cột `?` trơ không lý do.

## 3.41.0 — 2026-09-26

- **Trang So sánh mới** (`/compare`, UA+Admin): so sánh nhiều đánh giá đối thủ cùng dòng — ma trận tính năng (tự phân loại table-stake/khác biệt/tranh chấp), định vị, điểm rubric, monetization (+ xếp hạng độ gắt), pain-point & điểm yếu gộp cohort, và phần diễn giải agent (whitespace/đề xuất khác biệt).
- Hai chế độ: **builder tương tác** (tick app → ma trận client-side, xem nhanh) + **bản đã lưu** do `compare.sh` sinh. Nav "So sánh" thêm cho UA+Admin.
- Backend: lệnh AF `compare.sh` (+ tools/compare_build.py, compare_push.py) + migration **0045_competitor_comparisons**.

## 3.40.1 — 2026-09-26

- Đổi nhãn tab + ô thống kê **"Findings" → "Phát hiện"** (rõ nghĩa hơn); giữ id/route cũ.
- Ô **coverage** thêm ⓘ giải thích: coverage = ĐỘ SÂU khảo sát trung bình 10 mảng (0–100% mỗi mảng), KHÁC với "VALID · 36 PASS" (checklist đạt/chặn) — coverage thấp là do vài mảng bị chặn trần (thông báo cần dõi dài ngày, premium không mua được…).

## 3.40.0 — 2026-09-26

- Competitors (list): **PackageName** chuyển xuống dưới developer trong cột App (bỏ cột Package riêng); thêm cột **Mức** (ev_scope: Đầy đủ / Chỉ store); filter mức đánh giá đổi từ dropdown sang **2 checkbox** (mặc định TÍCH "Đầy đủ", BỎ TÍCH "Chỉ store" → mặc định chỉ hiện app đã cài); **chip tag bấm được** để lọc nhanh theo tag (bấm lại để bỏ lọc).
- Competitor detail: **sửa tag ngay trên trang** (thêm bằng ô nhập/Enter, bỏ bằng ×) — lưu qua RPC `competitor_set_tags` (chỉ UA/Admin active, server chuẩn hoá trim/lowercase/khử trùng/≤20). Cần migration AF **0044_competitor_tags_rpc** (đã áp DB).

## 3.39.2 — 2026-09-26

- Tab Kiếm tiền: dời 2 bảng thô (**Mạng quảng cáo** + **Ad unit AdMob**) xuống CUỐI tab dưới nhóm "Số liệu thô từ APK (tham khảo)" — phần trên giờ ưu tiên nội dung diễn giải (vị trí ads, IAP, bidding, phân luồng).
- Giải thích ngay dưới bảng: **Số tham chiếu** = số lần lớp/chuỗi SDK mạng đó xuất hiện trong code APK dịch ngược (ước lượng độ tích hợp: cao = mạng chủ đạo; 1–5 = adapter đi kèm mediation, có thể không bật).

## 3.39.1 — 2026-09-26

- Competitor detail: đổi thứ tự tab (Tổng quan · Tính năng · Kiếm tiền · Màn hình · Findings · Người dùng nói gì · Cơ hội · Báo cáo · **Logs**); tab 'Độ phủ' đổi tên thành **Logs**.
- Chuyển khối **Phiên đánh giá** (session selector) từ hero xuống trong tab **Logs** — Logs giờ = nhật ký đánh giá (phiên + bảng độ phủ 36 tiêu chí).
- Ô thống kê **review store** và **cold start** khi trống LUÔN nêu lý do (viền + ⓘ + dòng lý do): review store null = Play chưa xếp hạng app; cold start null = phiên chưa đo D11 (NOT MEASURED). Hết cảnh '—' trơ không lý do.

## 3.39.0 — 2026-09-26

- Competitors: thêm filter theo **mức đánh giá** (ev_scope: Đầy đủ / Chỉ store).
- Quyền xem Competitors (list + detail) giới hạn **chỉ UA + Admin** (route guard + ẩn nav với role khác). RLS enforcement sâu = migration 0044 (đang chờ duyệt).

## 3.38.3 — 2026-09-26

Đổi khái niệm 'tier' → 'ev_scope' (full=Đầy đủ / store_only=Chỉ store); AFC đọc ev_scope, fallback A/B cũ.

## 3.38.2 — 2026-09-26

Đổi nhãn 'Tier A/B' → 'Đầy đủ' / 'Chỉ store' (rõ nghĩa hơn) ở badge + tab Độ phủ; giữ mã A/B bên trong.

## 3.38.1 — 2026-09-26

- Mã đánh giá (eval_id) hiện thêm trong bộ chọn phiên.
- Dữ liệu consent/CMP đã sửa false-positive (chỉ còn Google UMP + IAB TCF cho nhóm app emoji).

## 3.38.0 — 2026-09-26

Tab Kiếm tiền đào SÂU + evaluate_time + Play link rõ:
- **Mediation & Bidding**: platform mediation chính (ironSource LevelPlay/AppLovin MAX) + nguồn bidding (Amazon APS/TAM, BidMachine). Ghi rõ waterfall/eCPM cần runtime.
- **Chi tiết kỹ thuật monet**: định dạng ad (banner/native/interstitial/rewarded/app-open), consent/CMP (UMP + IAB TCF), billing (Play Billing v5 ProductDetails), chuỗi premium/unlock, attribution SDK.
- **Phân luồng user / A-B / segmentation**: Firebase Remote Config, install-referrer/campaign, geo/EEA-DMA routing, cờ config remote.
- **Endpoint & cờ cấu hình ad**: host config ad + key ad/consent.
- Hero thêm **thời điểm đánh giá** + link **Play Store** rõ hơn.

## 3.37.0 — 2026-09-26

- **Mã đánh giá (eval_id)** ổn định theo package+version (vd `EV-7DA56`) hiện ở hero — để dễ tham chiếu khi trao đổi.
- **Tab Kiếm tiền** (mới): tổng quan Ads/IAP + bảng **mạng quảng cáo** (mediation, ref count) + bảng **ad unit AdMob** (ID + ref
  từ static analysis) + **vị trí/thời điểm quảng cáo quan sát** (từ finding ad_placement) + **IAP/gói** (dải giá store + gói
  quan sát từ finding pricing/paywall). Mọi khu trống đều nêu lý do (app bị chặn cài / không có IAP).

## 3.36.2 — 2026-09-26

Overview: list điểm mạnh/yếu/pain rỗng hiện '—' (trỏ tab Findings) thay vì trống im lặng.

## 3.36.1 — 2026-09-26

Sửa các khu vực dữ liệu trống không có lý do trên competitor detail:
- **VoC**: đọc đúng schema `review_improvement.kept` (trước đọc `themes` sai) — nhóm review theo theme; nếu rỗng hiện RÕ lý do (NO_REVIEWS…).
- **Kiếm tiền / stat mạng ads**: `ad_networks/iap_sdks/trackers` lưu dạng object → đếm/hiện đúng (trước hiện 0/trống).
- **Màn hình**: app Tier B (bị chặn cài) hiện lý do "không có ảnh trải nghiệm" thay vì grid trống.

## 3.36.0 — 2026-09-26

Trang competitor detail hiện kết quả checklist ae.sh (đồng bộ AF v5.74.0):
- Badge **VERDICT** (VALID/FAIL · Tier A/B) ở hero + dòng phiên bản quy trình ae.sh.
- Tab **Độ phủ**: bảng 36 tiêu chí với trạng thái ✅PASS/⛔BLOCKED(lý do)/➖N/A/❌THIẾU.
- Tab **Tính năng**: feature matrix chuẩn hoá (key/label/có?/truy cập/ghi chú) để so sánh chéo app cùng dòng.
- Đọc từ `competitor_sessions.extra.coverage_manifest` + `.features`.

## 3.35.0 — 2026-09-25

**Thêm /competitors — sổ đánh giá app đối thủ (ae.sh / appEvaluate).** Cho MỌI role đọc.
- Route `/competitors` (danh sách gom theo package; tìm theo tên · package · developer · tag · category;
  lọc category/tag/kiếm tiền; sort) và `/competitors/:package` (chi tiết dựng theo phong cách report:
  hero, stat tiles, thanh phiên theo version, tab Tổng quan · Màn hình (gallery + lightbox) · Findings
  (lọc theo loại/category, mở evidence) · Người dùng nói gì (CHỈ review đóng góp cải tiến — bỏ seeding
  và than-ads chung chung) · Cơ hội · Báo cáo (markdown)).
- Đọc qua view `v_competitors` / `v_competitor_sessions` / `v_competitor_findings` (migration AF 0043);
  ảnh evidence từ bucket private `competitors` qua signed URL (`competitorImageUrl`).
- Nav "Competitors" (icon Radar) ở cả ADMIN_NAV lẫn MEMBER_NAV.

## 3.34.9 — 2026-09-18

**Cột "Ẩn" về cuối bảng /manage-apps.** Có 2 checkbox lọc hiển thị rồi nên nút Ẩn/Hiện không cần ở đầu nữa —
chuyển về cột cuối cùng (sau Last update) cho gọn nhìn.

## 3.34.8 — 2026-09-18

**Lọc hiển thị 2-checkbox (mặc định ẩn app đã ẩn, nhớ qua F5) + logo ưu tiên-3 từ code.**
- **/manage-apps**: bỏ dropdown "Hiển thị" → **2 checkbox** `Đang kinh doanh` (app chưa ẩn) và
  `Ngừng kinh doanh` (app đã ẩn). **Mặc định chỉ tick "Đang kinh doanh"** → app đã ẩn KHÔNG hiện; lựa chọn
  lưu `localStorage` (`manage-apps-avail`) nên **F5 giữ nguyên** (trước đây default = "tất cả" nên F5 lại hiện
  app ẩn). Lọc: `is_hidden ? avail.hidden : avail.active`.
- **`AppIcon` ưu tiên-3**: sau store/blueprint, thử `extra.icon_storage_key` (icon trích từ code repo, lưu
  bucket private `blueprints` key `app-icons/<code>.<ext>`) qua **signed URL** — chỉ admin đọc được (RLS 0024).
  Tool AF `scan_icons.py` bơm 9 app (lemuroid/reels/dramas/TT-VPN…). `types.extra` thêm `icon_storage_key`.

## 3.34.7 — 2026-09-18

**Logo app theo ưu tiên store→blueprint + ô nhập link golive ở /manage-apps.** App import ngoài pipeline
(không blueprint) trước hiện avatar chữ-cái dù đã golive. Nay:
- **`AppIcon` ưu tiên**: (1) icon golive từ Play (`extra.icon_url` — URL trên CDN công khai
  play-lh.googleusercontent.com, hiện thẳng, `onError` rơi tiếp) → (2) blueprint (Storage) → (3) chữ-cái.
- **Ô nhập "Store (golive)"** mỗi hàng ở `/manage-apps`: admin dán link Play, lưu vào `apps.extra.store_url`
  (`setAppStoreUrl`, merge — không đụng app_code/icon_url). Bỏ trống → auto suy link theo packageName. Link
  nhập tay **được ưu tiên** hơn link auto (vì packageName có thể đổi lúc build). Nút ↗ mở trang Play.
- `apps.extra` thêm `store_url`/`icon_url` (scan_integration chỉ ghi `integration` nên `extra` không bị xoá).

*Icon golive được điền bởi tool AF `resolve_store_icons.py` (cào `og:image` trang Play theo store_url/
packageName). App chưa golive (Play 404) → giữ blueprint/chữ-cái. Nguồn "đọc code" (ưu tiên 3):
`tools/scan_icons.py`.*

## 3.34.6 — 2026-09-18

**Tên app gọn + đánh dấu repo ngoài af-products.** App import từ git (chưa qua pipeline) có `apps.name` =
`org/repo` nên bảng hiện tên dài xấu (vd `Binary-Bridge-Labs/AND-TITAN-BROWSER2`). Thêm helper + component
`AppNameLabel` (`appMeta.tsx`) dùng chung `/apps` và `/manage-apps`:
- **Tên hiển thị gọn**: `apps.name` dạng `org/repo` → chỉ hiện phần repo (sau `/` cuối); app pipeline có appName
  sạch giữ nguyên. Tooltip giữ tên đầy đủ. Avatar chữ-cái cũng dùng tên gọn.
- **Dấu `*` đỏ phía trước** khi repo GitHub **không thuộc org `af-products`** (`isForeignRepo`) — đánh dấu app
  import ngoài pipeline; tooltip nêu org thật.

*(Logo cho các app external này là việc riêng: chúng không có blueprint lẫn checkout local, phải clone repo
private + trích icon lên Storage — tool server-side, làm sau.)*

## 3.34.5 — 2026-09-18

**Quản lý app: khôi phục nút Ẩn ra trước + thêm cột Family + siết ẩn app đã đánh dấu.** Ba tinh chỉnh cho
trang `/manage-apps` (và các surface chọn app):
- **Nút Ẩn/Hiện đưa lên đầu bảng.** Từ 3.34.0/3.34.1 sáu cột tích hợp (Funnel/Host/ASO/Legal/Landing/Git) đẩy
  nút Ẩn xuống **cột cuối (thứ 17)**, phải cuộn ngang mới thấy — người dùng tưởng đã mất. Nay chuyển thành **cột
  thứ 4** (ngay sau App/Family), luôn hiển thị không cần cuộn.
- **Thêm cột Family** (`family_code` + badge `master`/`#seq`) vào bảng quản lý — trước chỉ có ở danh mục `/apps`;
  dữ liệu đã sẵn trong `appsWithRuns`, nay hiển thị.
- **Luôn ẩn app đã đánh dấu ẩn** khỏi mọi surface chọn app: danh mục `/apps` và `AppSearchSelect` đã lọc từ trước;
  bổ sung lọc `!is_hidden` cho picker chọn app trong **Ads Builder**.

**Host phân loại theo slot ad màn nội dung (đồng bộ AF v5.45.1).** Cột Host ads giờ đúng cho app tích hợp host mà
lock không khai: scan nhận slot ad thật trong màn Home-trở-đi (Compose/XML), gate base-leftover. `HostCell` dùng
`ads.host_wired` + hiện bằng chứng (Compose/XML + nhánh) trong tooltip. `AppIntegration.ads` thêm
`host_wired`/`host_ref`/`host_kind`. Kết quả: 11 app full (funnel+host) + 2 funnel-only.

## 3.34.3 — 2026-09-15

**Funnel nhận qua dep (không lock) → marker ⚠ (đồng bộ AF v5.45.0).** Scan giờ bắt cả funnel tích hợp mà không ghi
lock (qua dep `com.bbl:funnel-*`). FunnelCell hiện **⚠** khi `ads.lock_missing` + lane trong tooltip — cảnh báo
"quy trình adsf bất nhất về lock". `AppIntegration.ads` đọc thêm `lane` / `lock_missing`.

## 3.34.2 — 2026-09-15

**Ads nhiều bản → hiện BẢN CUỐI + phân loại rõ host/funnel (đồng bộ AF v5.43.1).** App tích hợp ads qua nhiều nhánh
với version khác nhau: nay hiển thị **bản funnel cuối cùng** (chọn theo commit funnel.lock mới nhất).
- **Funnel** hiện engine+version bản cuối; có nhiều bản → thêm **·+N** (tooltip liệt kê toàn bộ lịch sử cũ→mới,
  đánh dấu host/funnel-only từng bản).
- **Host ads** phân loại theo bản cuối (🟢 Có / Tắt); nếu bản cuối chỉ funnel nhưng nhánh khác từng bật host →
  hiện **Tắt\*** (tooltip ghi chú).
- `AppIntegration.ads` đọc thêm `versions_seen` / `host_any_branch` / `date`; `IntegrationPanel` thêm mục
  "Bản funnel đã thấy" khi >1 bản.

## 3.34.1 — 2026-09-15

**Tách trạng thái tích hợp thành cột riêng ở /manage-apps.** Thay ô "Tích hợp" gộp bằng các cột độc lập cho dễ
quét/so sánh: **Funnel** (engine + version), **Host ads** (ads màn host: 🟢 Có / Tắt / —), **ASO**, **Legal**,
**Landing**, **Git** (icon repo). Component `Integration.tsx` thêm `FunnelCell`/`HostCell`/`AsoCell`/`LegalCell`/
`LandingCell`/`GitCell`. Danh mục `/apps` + trang detail vẫn dùng chips gọn (không đổi).

## 3.34.0 — 2026-09-15

**Trạng thái tích hợp app (đồng bộ AF v5.43.0, migration 0040).** Một số app đã tích hợp Ads (full/chỉ funnel)
nhưng AFC không thấy → khó quản lý, chồng chéo. AFC không truy cập git được; AF quét repo ghi `apps.integration`,
AFC CHỈ đọc lên hiển thị (con trỏ, không tự tính). Có ghi NGÀY QUÉT (`checked_at`).
- `AppRow` + 4 query app (`appsWithRuns` / `appsPublic` / `appDetailPublic` / `appDetail`) đọc thêm cột `integration`.
- Component `Integration.tsx`: `GithubLink`, `AdsBadge` (🟢 full / 🟡 funnel / —), `IntegrationChips` (Ads + ASO +
  Legal + Landing + github), `IntegrationPanel` (đầy đủ: github, ads engine/version/nhánh, AF version build+ads,
  aso/legal/landing, ngày quét).
- **ManageApps** (`/manage-apps`): thêm cột **Tích hợp** + filter **Ads** (full/funnel/none/chưa quét).
- **Apps** (`/apps`): thêm cột **Tích hợp**.
- **AppDetail**: section **Tích hợp (quét repo)** + link **GitHub** ở cả trang quản trị lẫn trang sản phẩm.
- App chưa quét hiện "chưa quét" (opt-in, không đổi app cũ).

## 3.33.0 — 2026-09-14

**Surface Multi-Version family (đồng bộ AF v5.40.0).** AF thêm mode `-mv` (1 master + N app con độc lập, chung
`family_code`). AFC hiện thông tin family (read-only, migration 0039):
- `AppRow` + query `apps` đọc thêm `family_code` / `family_role` / `family_seq` / `variant_spec`.
- **Apps** (`/apps`): thêm cột **Family** — `family_code` + badge `master` / `#seq`; app solo hiện `—`.
- **AppDetail**: badge `family <code> · master|member #seq` cạnh meta header (tooltip giải thích Multi-Version).
- Chưa có family nào thì mọi app hiện `—` (opt-in, không đổi app cũ).

## 3.32.0 — 2026-09-10

**Link video demo permission DIRECT trong AppDetail (đồng bộ AF v5.30.0).** ASO giờ sinh
`blueprint/aso/permission_videos/<perm>.mp4` (video demo foreground-service/quyền nhạy cảm, AI tự quay) +
`blueprint/aso/permission_videos.json` (host GitHub Pages public). AppDetail:
- Đọc `permission_videos.json` (`productAppAssets` → `ProductAssets.permissionVideos`) và hiện nút
  **🎥 Video &lt;PERMISSION&gt;** = link DIRECT (`url_raw_direct` raw.githubusercontent, tải thẳng) để nhân sự
  ASO tải về nộp Play Console (App content → Permissions), không cần giải nén.
- **Video VẪN nằm trong `aso.zip`** (nhẹ ~1-2MB — gói đủ mọi thứ trong một lần tải); link direct chỉ là lối tắt.

## 3.31.3 — 2026-09-09

**Hotfix build 3.31.2:** nhãn job_kind external dùng `'ads'` (hợp union `AppRunSummary.job_kind`) thay
`'aso'` (không có trong union → tsc fail, deploy 3.31.2 hỏng, prod giữ 3.31.1). Logic y hệt 3.31.2.

## 3.31.2 — 2026-09-09

**Fix (tiếp 3.31.1): suy `job_kind` thật trong `appDetailPublic` để `generateBlueprintRun` hoạt động** —
3.31.1 chưa đủ: đường `/apps/:id` (curated) đọc view `v_app_blueprints` (KHÔNG có `job_kind`) rồi tổng hợp
run với `job_kind:'generate'` **hardcode cho MỌI run** ⇒ `generateBlueprintRun` (tìm run generate đầu tiên)
= run mới nhất = **aso** (thiếu screens). App có run aso/ads đẩy `blueprint_run` mới hơn generate (vd 01s
Veil VPN có `aso-veil-vpn-…`) ⇒ design preview + design.zip thiếu screens; app không có (01n/01p) thì tình
cờ đúng. Fix: `appDetailPublic` suy `job_kind` từ tiền tố run_name (`aso-`/`legal-`/`ads*-`/`adzones-`/… =
external; còn lại `YYMMDD-…` = generate). Giờ `generateBlueprintRun` lấy đúng run generate cho MỌI app.

## 3.31.1 — 2026-09-09

**Fix: design preview / design.zip đọc từ run GENERATE thay vì run mới nhất** — `design_previews/`
(screens + `navigation_map.md`) thuộc run **generate/clone** (nơi build app + chụp màn). Nhưng
AppDetail đọc mọi asset từ `latestBlueprintRun` (run mới nhất có blueprint) = run **aso/legal** khi
chúng chạy SAU generate → snapshot của aso/legal thiếu screens ⇒ `design.zip` chỉ có asset thiết kế
(icon/bg/ob_hero), **thiếu `screens/` + `navigation_map.md`** (user báo tải về không khớp storyboard).
Tách nguồn: design_previews đọc từ `generateBlueprintRun(app)` (alias `latestAdzonesRun` — run
generate/clone), aso/legal vẫn từ latest. `productAppAssets(runName, designRun)` +
`designZipBytes(designRun)`. Không đổi RLS/schema.

## 3.31.0 — 2026-09-09

**Nút tải design.zip (song song aso.zip)** — AppDetail (bản curated) thêm nút **🖼️ Tải design.zip**
(`<code>-design.zip`) cạnh **📦 Tải aso.zip**, gói toàn bộ `design_previews/**` = mockup + `navigation_map.md`
+ `screens/` storyboard (ảnh THẬT mọi màn app). Thêm `designZipBytes(runName)` trong `queries.ts` (fflate
`zipSync`). Nút hiện khi app có design preview. Đồng bộ kit AF v5.28.0 (design_preview = ảnh mọi màn
Android+iOS; navigation_map GỘP vào `design_previews/`). **KHÔNG cần migration RLS mới** — `design_previews/`
đã whitelist non-admin ở 0023.

## 3.30.1 — 2026-09-09

**Fix: landing page hiện LINK thay vì chỉ embed** — AppDetail resolve `landingUrl` (Marketing URL) từ
`review_notes.md` bằng regex quá chặt (`/Marketing URL:/`) nên trượt khi aso-expert viết
`**Marketing URL / Website**:` và URL bọc trong `` `backtick` ``. Nới regex trong `queries.ts`: cho phép
text giữa "URL" và ":" + strip backtick (áp cho cả Support URL). Kèm fix phía kit (AF v5.27.1:
`landing_publish.sh` ghi `marketing_url.txt` — nguồn ưu tiên hơn) nên landing luôn có link. (Phát hiện ở app Veil VPN 01s.)

## 3.30.0 — 2026-09-07

**Ads Builder nâng cấp phục vụ `adsx.sh` (adplan/2)** — soạn ad-contract đầy đủ cho một app rồi tạo order
`type=adsx` → `./adsx.sh <orderCode>` tích hợp funnel bfx + ads Home-trở-đi một run.
- Wizard 6 bước: App → **Style/Theme** (colorsystem dùng chung) → Layout → **Funnel (bfx)** (type mỗi màn từ
  catalog `bfx_catalogs`, serial auto, resource-gate shift-left port từ `validate_config.py`) → **Ads Home-trở-đi**
  (nav map + **ảnh thật** từng màn từ `blueprint/adzones` + zone overlay + touchable list, Back luôn có) → Kích hoạt.
- Đọc adzones từ **run generate/clone** (`latestAdzonesRun`) — không dính run ads/adsx rỗng (bug run pointer).
- Bỏ Ads V2 cũ (`add_ads {adsV2}`); tab mới tạo order `type=adsx` (payload app_code/ad_plan_id/serial/bfxVersion/scope).
- `bfxValidate.ts` (resource-completeness) · `queries.ts` bfxCatalogs/bfxCatalog · `types.ts` adplan/2 + RequestType 'adsx'.
- Tái dùng `NavMap`/`Shot`/`archPos` từ AdZonesView cho editor Home-trở-đi (ảnh thật), UI touchable list mới.

## 3.29.6 — 2026-09-03

**Link landing page hiện NỔI BẬT trên trang app** — giúp người xem AFC nhận ra app đang xem ngay. Trước:
landing URL chỉ parse từ `review_notes.md` (app không có review-notes ⇒ mất link) và chỉ là 1 nút nhỏ.
- `landingUrl`/`supportUrl` lấy theo thứ tự tin cậy: `aso/metadata/marketing_url.txt` / `support_url.txt`
  (chuẩn fastlane) → trường `marketingUrl`/`url` trong `landing.json` → parse `review_notes.md`.
- Hiện **URL landing rõ ràng ngay dưới tên/package app** (link bấm được, mở tab mới), ngoài nút "Landing
  page" + section preview đã có. App không có landing thì không hiện gì (không đổi).

## 3.29.5 — 2026-09-03

**Hotfix build 3.29.4.** Comment JSDoc của `appIcon` chứa chuỗi `legal/*` + `/icon.png` ⇒ ghép thành
`*/` đóng block-comment sớm ⇒ `tsc` vỡ cả file (v3.29.4 deploy FAIL trên Vercel, production giữ 3.29.3).
Đổi ví dụ path trong comment sang `legal/<slug>/icon.png`. Nội dung 3.29.4 (icon iOS) giữ nguyên.

## 3.29.4 — 2026-09-03 · ⚠️ build hỏng, thay bằng 3.29.5

**Icon app iOS hiện được** (Inkling/Summonster… trước là chữ-placeholder). `appIcon` chỉ tìm
`aso/icon_512.png` + `design_previews/app_icon.svg` (layout Android); iOS để icon ở
`design_previews/appicon_master.png` (Inkling) hoặc `legal/<slug>/icon.png` (Summonster). Mở rộng
truy vấn (`.or` eq/like) bắt thêm các path đó + `aso/icon/*` — vẫn trong whitelist non-admin, ưu tiên
theo alphabet path. App không có icon trong blueprint (Scout/PocketZen) vẫn fallback chữ cái.

## 3.29.3 — 2026-09-03

**Sửa lỗi TRỐNG THẬT SỰ: mọi query blueprint còn select cột `content_b64` đã bị DROP ở migration
0035 → lỗi 42703, cả query hỏng.** Đây mới là gốc rễ 3.29.2 chưa chạm (3.29.2 sửa parser nhưng query
đã chết trước đó). `productAppAssets` bọc `.catch(()=>[])` nên nuốt lỗi → trang app TRỐNG; `appIcon`
throw → icon không load (cả trang list lẫn detail). **Ảnh hưởng MỌI app** (Android lẫn iOS) mở sau 0035.
- Bỏ `content_b64` khỏi cả 6 `.select(...)` (`appIcon`, `detectPackageName`, `blueprintFile`,
  `blueprintDir`, appearance manifest, spec) → chỉ còn `path,content_type,storage_key`.
- `resolveContent` chuyển **storage-first**: bytes luôn tải từ Storage qua signed URL; `content_b64`
  chỉ còn cho schema cũ chưa migrate. Cơ chế signed-URL đã verify end-to-end (sign→fetch trả content).

## 3.29.2 — 2026-09-03

**Trang app iOS không còn TRỐNG — AFC đọc được layout ASO của App Store.** Trước đây `productAppAssets`
chỉ hiểu layout ASO Android (`aso/title.txt`, `full_description.txt`, `icon_512.png`, screenshot
`NN.png`) nên MỌI app iOS (Summonster, Inkling, Scout…) hiện trống (`hasAso=false`), dù blueprint có đủ
file. Không đụng schema/RLS — chỉ tầng parse + render (`queries.ts`, `AppDetail.tsx`, `types.ts`).
- **Screenshot**: matcher nới cho tên `NN_name.png` (iOS) ngoài `NN.png` (Android); gom 2 bộ
  `appstore/screenshots/6.5in|6.9-inch` vs `raw`, **ưu tiên bản đã đóng khung**, dedupe theo tên file.
- **Fallback iOS metadata**: title/short/full lấy từ `aso/landing.json` (`appName`/`tagline`/`heroSub`,
  strip markup `{u:}`/`{b:}`) khi không có file `.txt` Android.
- **Landing page**: section mới — nút xem `aso/landing/index.html` inline (iframe sandbox) + link
  Marketing URL live. **Reviewer notes**: section mới đọc `aso/review_notes.md`, trích Marketing/Support URL.
- `ProductAssets` thêm `landingUrl` / `supportUrl` / `landingHtml` / `reviewNotesMd` (null cho app Android).

## 3.29.1 — 2026-09-02

**Reskin nhẹ — màu brand + icon nav.** Giữ triết lý console mật-độ-cao và dark mode; không đụng logic/queries/Supabase.
- Thêm palette brand **`primary`** (blue 50–950) qua `@theme` trong `index.css` — tách khỏi 3 màu-có-nghĩa (đỏ/vàng/lục).
- **Nav** (`Shell.tsx`): logo tile brand + **icon lucide** cho từng mục; active state đổi từ đen đặc sang
  `bg-primary-50 text-primary-700` (dark: `primary-950/300`).
- Mọi **nút primary + tab active** (Login/Ads/Requests/Stores/Users/AdsBuilder…): `bg-neutral-900`+đảo-màu →
  **`bg-primary-600 hover:bg-primary-700`**, đồng nhất cả sáng lẫn tối.
- Gộp accent cũ **teal → primary** để không chỏi màu.
- Dep mới `lucide-react`; đã cập nhật cả `pnpm-lock.yaml` (Vercel deploy `pnpm install` frozen).

## 3.29.0 — 2026-08-29

**AdZones/Ads Builder/Ads V2 + Quản lý app.**
- **AdZones editor**: zone overlay MẢNH trên ẢNH màn THẬT (Plan-B, theo archetype) — không còn list phẳng/mockup Home.
- **Ads Builder**: cột APP hiện **icon + tên** (không chỉ mã); ô **tên kịch bản** dời xuống cuối bước Lưu (cạnh nút);
  nhận `?edit=<id>` mở thẳng plan để sửa; nav-map ở bước "Ads Home-onward" (bấm node nhảy tới màn).
- **Ads V2** (tab Yêu cầu): chọn app (component mới **`AppSearchSelect`** — search icon+tên+**packageName**, dropdown dài)
  → lọc kịch bản (ad_plan) của app → **Build Now** tạo order (`add_ads`+`{adsV2,ad_plan_id}`); nút **✎ Sửa** → Ads Builder.
- **Quản lý app**: thêm **cột Platform** (🤖 Android /  iOS) + **filter Platform** + **filter Hiển thị** (available/đã-ẩn).
  `appsWithRuns` select thêm `platform`; type `AppRow.platform`.

## 3.28.0 — 2026-08-29 (đi cùng AF v5.19.0 / migration 0034)

**Trang quản lý Store `/stores` — CRUD đầy đủ.** Trước đây phải sửa DB tay để tạo/gán store.
- Route mới `/stores` (admin) + mục nav **Stores**. Bảng liệt kê store: mã (aNNN), tên/brand, slug, GitHub org, trạng
  thái PAT, số app, enabled.
- **Tạo / sửa / xoá store** (RLS authenticated): name, slug, `store_code` (nút **Cấp mã** gọi RPC `alloc_store_code`),
  display_name (brand), support_email, GitHub org (extra.github_org, dùng cho legal repo-per-app), github_repo (site
  Pages legacy), website/Play Console URL, enabled. Xoá chặn nếu store còn app liên kết.
- **GitHub PAT** (modal): set/clear qua RPC `set_/clear_store_github_credential` (mã hoá server-side, không đọc lại
  được). Ghi rõ PAT chỉ cần khi máy chạy legal/ASO KHÔNG có `gh` owner của org.
- Đọc từ view an toàn `v_stores` (không lộ ciphertext). `src/routes/Stores.tsx`, `src/lib/queries.ts` (+store CRUD).
- Yêu cầu **AF migration 0034** (grant `store_code` + RPC `alloc_store_code`).
- Dọn dead-code `AdZonesView.tsx` (hàm `cap` không dùng sau refactor) để build xanh.

## 3.28.3 — 2026-08-29

**Fix nav map không hiện ảnh.** Node nav là CamelCase (Home/TxnDetail/BudgetDetail) còn manifest là snake-thường
(home/txn_detail/budget_detail) → so `===` phân biệt hoa/thường nên không lấy được ảnh. Sửa `shotForScreen` khớp
**chuẩn hoá** (lowercase + bỏ `_`). Giờ 8 màn chính hiện ảnh thật; sheet/funnel/intent (no manifest) vẫn là node chữ.

## 3.28.2 — 2026-08-29

**Ads Builder: nhúng Navigation map vào bước "Ads Home-onward".** Người soạn kịch bản ads nhìn ngay quan hệ giữa các
màn (node = ảnh THẬT, màu thật) để đặt ads đúng chỗ. Bấm node trên sơ đồ → nhảy tới màn đó để gắn ads. `NavMap`
export dùng chung giữa tab Ad zones và wizard Ads Builder (`AdsBuilder.tsx`).

## 3.28.1 — 2026-08-29

**AdZones dựng lại: Navigation map + danh sách màn (Plan B).** Bỏ editor schematic cũ. Tab Ad zones giờ 2 phần:
- **(1) Navigation map** — parse `navigation_map.md` (mermaid) → sơ đồ điều hướng **auto-layout** (BFS theo tầng, không đè
  node), node = **ảnh màn thật** (từ `adzones.screenshot` khớp tên màn), **zoom/pan** (nút + cuộn + kéo). Node chữ =
  màn chưa chụp ảnh / intent hệ thống. Bấm node → mở editor màn.
- **(2) Danh sách màn (Plan B)** — grid mỗi màn = **ảnh thật** + số zone; bấm mở **editor**: ảnh thật + **zone-cards**
  (đặt native/banner click-to-add, không overlay che ảnh) + **touchables** (gồm synthetic Back) gắn inter/reward có
  **kiểm policy**, xuất ad-plan. Degrade an toàn khi thiếu nav_map/ảnh. `AdScreenEditor` giữ controlled (wizard dùng chung).

## 3.27.2 — 2026-08-28

**AdZones editor: về tương tác zone-inline (theo ý người dùng) + Back touchable.**
- **Sơ đồ zone tương tác là MẶC ĐỊNH** lại (zone inline theo luồng màn, click-to-add hoặc kéo-thả) — thay vì ảnh-thật-với-drop-cards. Ảnh màn thật chuyển thành **nút toggle "🖼 xem ảnh màn thật"** (chỉ xem, tham khảo).
- **Danh sách Touchables luôn hiện** + thêm mục **synthetic "⬅ Back (thoát màn)"** cho mọi màn → gate được interstitial khi back (mẫu ad phổ biến). `AdZonesView.tsx`.

## 3.27.1 — 2026-08-28

**AdZones image-mode: sạch, không che ảnh.** 3.27.0 phủ bar zone full-width lên ảnh ở vị trí đoán → che nội dung, xấu
(manifest không có toạ-độ pixel nên không overlay chính xác được). Sửa: **ảnh màn thật để NGUYÊN VẸN**, chỉ có **pin nhỏ ở
mép trái** gợi ý vị trí dọc theo archetype (không che), và **zone drop-cards** liệt kê gọn bên dưới ảnh để kéo/thả. `AdZonesView.tsx`.

## 3.27.0 — 2026-08-28 (đi cùng AF v5.14.0)

**AdZones editor: render ẢNH MÀN THẬT thay mockup cứng.** Trước đây mọi màn hiện chung một mockup Home (Settings vẫn
ra balance card + feed → sai). Giờ editor đọc `manifest.screenshot` (adzones.py khớp ảnh trong blueprint:
design_previews/screens → clone_shots → image_refs; home theo layout classic/midnight/paper) và **render đúng ảnh màn
đó** (qua `blueprintFile`→data-URL), **phủ zone** lên theo archetype (below-header/content-flow/in-feed/scaffold-dock —
neo dọc gần đúng). Màn chưa có ảnh → fallback mockup cũ. `AdScreenEditor` nhận thêm `runName` để tải ảnh.

## 3.26.1 — 2026-08-28

**AdZones editor: mục "Touchables" tường minh.** Trước đây touchable chỉ hiện dạng tile trong phone → khó thấy/thiếu.
Thêm section **"Touchables · bấm để gắn adsEvent"** dưới phone, liệt kê MỌI touchable của màn (chip rõ ràng, badge
INT/RW, empty-state khi matcher chưa dò được). Đi cùng AF v5.13.1 (adzones.py: màn không-đổi-theo-layout gán
`layout=default` → hiện ở mọi layout; dò touchable mạnh hơn — bắt cả `onClick={}`). `AdZonesView.tsx`.

## 3.26.0 — 2026-08-28 (đi cùng AF v5.13.0)

**Ads Builder — menu riêng, wizard soạn ad-contract đầy đủ.** Không chỉ editor trong tab blueprint nữa.

- Menu trái mới **"Ads Builder"** (admin) · route `/ads-builder` · `AdsBuilder.tsx`.
- Landing = **list plan đã lưu** (bảng `ad_plans`, migration 0033) — mở/sửa/xoá.
- Wizard **5 bước**: App → template funnel BF (seed `bfTemplates.ts`) → style/layout → ads Home-onward
  (editor phone-in-context per màn) → Lưu (nháp | sẵn-sàng) + xem trước JSON.
- `AdZonesView`: tách **`AdScreenEditor`** (controlled) để wizard dùng lại chung editor một màn.
- queries `adPlans/adPlan/saveAdPlan/deleteAdPlan` + type `AdPlan/AdPlanBody`. RLS admin-only.

## 3.25.1 — 2026-08-28

**AdZones editor: phone-in-context.** Thay danh sách zone phẳng bằng **phone mockup thật** — zone chèn đúng vị trí
ngữ cảnh (below-header dưới tiêu đề · content-flow trước feed · in-feed giữa các dòng giao dịch · scaffold-dock trên
nav-bar), thẻ balance gradient + tiles (touchables) + nav-bar trang trí. Kéo-thả/gắn event/kiểm policy giữ nguyên;
chỉ nâng diện mạo cho khớp bản PoC (không còn "đơn điệu"). `AdZonesView.tsx`.

## 3.25.0 — 2026-08-28 (đi cùng AF v5.12.0)

**AdZones — editor kéo-thả ads trong tab Blueprint.** Đọc artifact mới `blueprint/adzones/` (schema `adzone/1`, do
`tools/adzones.py` sinh lúc build) và render editor thay cho JSON thô.

- Group blueprint mới **`adzones/`** ("Ad zones") ở `src/lib/blueprint.ts` (`groupOf`/`GROUP_LABEL`/`GROUP_ORDER`);
  admin-only (không vào `PRODUCT_GROUPS` → không cần nới RLS).
- Viewer mới `src/routes/blueprint/AdZonesView.tsx`: **bước 1** bắt chọn **style + layout** (zone bám layout, không phục
  vụ mọi biến thể trong một canvas) → **bước 2** canvas kéo-thả native/banner vào zone hữu hạn + gắn adsEvent
  Interstitial/Rewarded lên touchable, **kiểm policy tại chỗ** (inter trên micro-interaction → chặn; rewarded thiếu
  value-gate → chặn; cap<15s → cảnh báo; tên trùng → chặn), xuất `ad-plan` JSON + validation tổng.
- `BlueprintTab.tsx`: route file `adzones/*` → `AdZonesView` (tự đọc cả thư mục qua `blueprintDir`).
- Chỉ đọc + soạn plan client-side (chưa persist plan / chưa sinh code). Xem `instructions/adzones.md`.

## 3.24.10 — 2026-08-26 (đi cùng AF v5.10.0)

**Design preview → STORYBOARD đồng bộ.** Trang chi tiết app (`/apps/:id`) nâng section "Design preview":
- **Màn hình (storyboard)**: ảnh THẬT từ `design_previews/screens/*` xếp theo THỨ TỰ (prefix số), tỉ lệ phone,
  **click phóng to** (lightbox) — PM xem toàn bộ thiết kế app đã build, khỏi cài.
- **Design assets** (icon/ornament) tách lưới riêng; nút "Xem mockup đầy đủ" (`index.html`) giữ nguyên.
- Không đổi DB/query — đọc `designImages` sẵn có, tách theo path `/screens/`. Ăn cho MỌI app đã `blueprint-push`
  (gồm 29 app cũ vừa backfill + clone source-modify).

## 3.24.9 — 2026-08-26

**Đơn Ads integration: BẮT BUỘC đính kèm link ads script (Google Sheet ad-contract).**
- Form `add_ads` thêm field **Link ads script** (bắt buộc) + **thông báo** phải đặt “Anyone with the link · Viewer”.
- Chặn gửi (stop) nếu: thiếu link · link không phải Google Sheet/Drive.
- Kiểm quyền xem THẬT ở lúc chạy: ads.sh tải CSV export của sheet — link private ⇒ không tải được ⇒ đơn **dừng**
  (AF v5.8.0). AFC chỉ chặn định dạng + thông báo (trình duyệt không tự kiểm chứng quyền xem do CORS).
- Payload đơn thêm `ads_script`. PATCH, không đổi DB (payload là jsonb tự do).

## 3.24.8 — 2026-08-24 (đi cùng AF v5.4.1)

**Click cả HÀNG mở trang chi tiết app** (đỡ phải tìm trong AFC) — cho mọi user (admin lẫn non-admin):
- `/apps`: click hàng → `/apps/:id` (trang danh mục sản phẩm của app).
- `/manage-apps` (admin): click hàng → `/manage-apps/:id`; control con (ô chọn Team, nút Ẩn/Hiện) `stopPropagation` để không điều hướng nhầm.
- `/requests` (Yêu cầu — cả "Đơn của tôi" lẫn admin): click hàng đơn hàng → trang chi tiết app tương ứng
  (`/apps/:id`), map `target_app_code`/`result.app_code` → app id qua danh mục app (`app_code` + `app_codes[]` cũ);
  đơn chưa có app thì hàng không click. Nút Huỷ/Hành động `stopPropagation`.
- `ui.Row` thêm prop `onClick`/`className` (cursor-pointer + role=link + phím Enter/Space) — tương thích ngược.
- PATCH, không đổi API/DB.

## 3.24.7 — 2026-08-21 (đi cùng AF v5.3.4 · DB schema_version=28)

**Mã request 4 ký tự** (AF migration 0028): mã đơn giờ `<m|a|s>+3 base36` (vd `m003`) thay cho `rNNNNN`.
AFC hiển thị mã do RPC trả về (không cần đổi logic); chỉ sửa chú thích. Tin Discord kèm dòng
`Chạy trên AF: ./order.sh <mã>`.

## 3.24.6 — 2026-08-21 (đi cùng AF v5.3.3 · DB schema_version=27)

**Team app** (AF migration 0027 `apps.team`): 
- `/manage-apps`: cột **Team** với ô chọn (admin gán Auto/Titan/—) + bộ lọc theo team.
- `/apps` (danh mục sản phẩm): cột Team (badge, read-only) + bộ lọc theo team.
- Chỉ là nhãn thống kê — KHÔNG đụng GitHub (AF lo cấp quyền GitHub team lúc auto-push; xem AF v5.3.3).

## 3.24.5 — 2026-08-21 (đi cùng AF v5.3.2 · DB schema_version=26)

- **Admin đổi mật khẩu user:** trang Users thêm nút "Đổi MK" cho user khác → modal đặt mật khẩu mới (RPC
  `admin_set_user_password`, SECURITY DEFINER + pgcrypto — AF migration 0025; không cần service_role).
- **Make app — bỏ 2 mode** `changeColorSystemAuto`/`changeStyleAuto` (không còn dùng); còn `changeLayoutAuto` +
  `changeFeatureExtremeAuto`.
- **Make app — tự nhận diện nguồn từ link:** bỏ dropdown src; nhập link → hiện nguồn (Google Play / App Store /
  GitHub / Figma). changeFeatureExtremeAuto chặn nếu link không phải Play/App Store.
- **Discord** (AF migration 0026): tin báo order mới kèm **full payload** (jsonb_pretty, cắt <2000).

## 3.24.4 — 2026-08-21 (đi cùng AF v5.3.1 · DB schema_version=24)

**Fix deploy:** cập nhật `pnpm-lock.yaml` cho `fflate` (thêm ở 3.24.3 bằng npm nên pnpm-lock lệch → Vercel
`pnpm install` fail, 3.24.3 KHÔNG lên production). 3.24.4 = 3.24.3 (nút Tải aso.zip) + lockfile khớp.

## 3.24.3 — 2026-08-21 (đi cùng AF v5.3.1 · DB schema_version=24)

**Tải aso.zip:** trang app detail `/apps/:id` thêm nút **📦 Tải aso.zip** — gói toàn bộ `blueprint/aso/`
(icon 512, feature graphic, screenshots, title/short/full description, release notes, policy…) thành zip client-side
(fflate) để nhân sự ASO submit lên store. Non-admin ASO tải được (aso/ trong whitelist RLS). Zip bỏ tiền tố `aso/`,
tên file `<appCode>-aso.zip`.

## 3.24.2 — 2026-08-21 (đi cùng AF v5.3.1 · DB schema_version=24)

**Fix:** trang Danh mục sản phẩm `/apps` giờ **lọc bỏ app đã ẩn cho MỌI người** (kể cả admin). Trước đó admin
vẫn thấy app ẩn ở `/apps` vì RLS cho admin đọc hết — nay lọc client-side. App ẩn chỉ còn ở `/manage-apps` (có
badge "ẩn" + nút Hiện). (Non-admin vốn đã không thấy do RLS.)

## 3.24.1 — 2026-08-21 (đi cùng AF v5.4.0 · DB schema_version=24)

**Align legal + whitelist appearance (AF migration 0024).**
- Trang sản phẩm đọc legal đúng shape thật: URL Privacy/Terms từ `legal/URLS.json` (`pages.privacy`/`pages.terms`),
  verdict từ `aso/legal_urls.json`.
- Form ASO đọc `blueprint/appearance/variants.json` (manifest biến thể AF v5.4.0) để dựng picker Layout×Style;
  RLS 0024 mở `appearance/` cho non-admin nên picker chạy cho cả role dev/ua/aso.

## 3.24.0 — 2026-08-21 (đi cùng AF v5.4.0 · DB schema_version=23)

**Cổng nhiều người dùng: tạo user + hàng đợi yêu cầu + phạm vi non-admin.** (AF migrations 0020–0023.)

- **Tạo người dùng (admin):** trang Users thêm form tạo user trực tiếp (email+mật khẩu+role) không cần
  service_role — qua `pending_invites` + client tạm `signUp` (không văng session admin). Role mới
  `dev`/`ua`/`aso` (ngoài admin); v1 mọi role non-admin quyền giống nhau (đọc + đặt yêu cầu). Ô chọn 4 role
  thay nút gạt, giữ chốt "không hạ/khoá admin cuối".
- **Đặt yêu cầu (`/requests`, mọi role):** 3 loại — Make app / Ads integration / ASO. Chọn bản AF (admin
  lock/unlock qua bảng `af_versions`, default = bản mở mới nhất). Make app: mode (bỏ generate), `-v`=3,
  changeFeature ép store/appstore, Team (Auto/Titan), **ASO bắt buộc**, **google-services.json bắt buộc**,
  upload ảnh/file tự do (bucket `request-uploads`). Ads: appCode + funnel/ads. ASO: appCode → picker Layout×Style
  độc lập (đọc `appearance/variants.json` nếu có, không thì nhập tay) + store/appVersion/releaseNote/onPhoneName.
  Mã đơn `rNNNNN` (AF chạy theo mã). User xem/huỷ (khi chưa in_progress); admin xem tất cả + đổi trạng thái + reject;
  make_app done → trả `appCode`.
- **Báo Discord order mới:** trigger DB `pg_net` → Discord, webhook trong Supabase Vault (không lộ browser).
- **RBAC coarse:** non-admin chỉ ĐỌC business tables + đặt đơn; ghi = admin. Bảng nội bộ (runs/lessons/bugs/
  libraries/tags/ads) khoá đọc về admin; view nội bộ `security_invoker`.
- **Tách 2 trang App:** `/apps` = **danh mục sản phẩm** (mọi user) với trang detail **thân thiện** (hero+feature
  graphic+icon, screenshots, mô tả, "có gì mới", design preview, legal, chỗ dành sẵn Tải APK) — chỉ đọc blueprint
  whitelisted (`aso/`+`design_previews/`+`legal/`). `/manage-apps` = **quản lý** (admin) với detail file-browser
  blueprint đầy đủ + **ẩn/hiện app** (`apps.is_hidden`). Nav non-admin chỉ Apps + Yêu cầu.

## 3.23.1 — 2026-08-17 (đi cùng AF v4.7.0 · DB schema_version=17)

**Blueprint đọc từ Storage (AF v4.7.0):** bytes blueprint đã dời sang Supabase Storage (bucket `blueprints`),
`blueprint_files` chỉ còn metadata. `queries.resolveContent()` chuẩn hoá mọi row về shape `{path,content_type,
content_b64}` — content_b64 lấy từ DB (row cũ) hoặc **tải Storage qua signed URL** (`createSignedUrl` 120s) rồi
encode base64 (`blueprint.bytesToB64`). Mọi viewer (BlueprintTab/HtmlMockup/appIcon/detectPackageName) KHÔNG đổi.

**App code trên UI (AF v4.6.0):** trang Apps + AppDetail hiện **mã app 3 ký tự** (`appCodeOf`) — badge cạnh tên,
tìm kiếm + sắp xếp theo `code`.

**Docs:** thêm `docs/ROADMAP.md` — bản thiết kế bền cho nâng cấp AFC đa người dùng (RBAC + Storage + Requests).

## 3.22.0 — 2026-08-02 (đi cùng AF v3.22 · DB schema_version=13)

**Ads scenario definition:** catalog lưu `definition` jsonb (scenario.json đầy đủ). Trang
`/ads/scenarios/:id/:version` và `/ads/apps/:app` render screens/slots/flow/placements/gates/verify —
không còn chỉ counts. Usage history query lọc server-side theo app/scenario.

## 3.21.0 — 2026-08-02 (đi cùng AF v3.21 · DB schema_version=12)

**Tab Ads** (`/ads`, `/ads/apps/:app`, `/ads/scenarios/:id/:version`):
- Danh sách app đã gắn kịch bản (view `v_ads_scenario_by_app`) — scenario/profile/lib/outcome mới nhất.
- Lịch sử usage theo app (`v_ads_scenario_usage_history`) kèm pin AF / code_base / lib / content_sha,
  snapshot summary lúc ghi, so catalog hiện tại, deltas/notes.
- Catalog scenario@version (`ads_scenario_versions`) + profile matrix (`v_ads_profile_matrix`).
- `Run.job_kind` bổ sung `legal` | `ads`.

Chi tiết phía framework: `app-factory/RELEASE.md` § v3.21.

## 3.17.0 — 2026-08-01 (console-only; AF 3.9→3.17 không có thay đổi AFC nên nhảy thẳng từ 3.8.0)

**Trang "Apps" (`/apps`)** — lối vào theo APP thay vì theo run (một app sinh nhiều lần thì tìm
blueprint qua danh sách run rất khó):
- Danh sách mọi app với ô tìm kiếm (tên/package) + sắp xếp theo **last update** (mặc định) /
  **thời điểm tạo** / **tên**. "Last update" suy từ run gần nhất (không có cột riêng trong DB).
- Cột Blueprints = số run đã push blueprint (con trỏ `runs.extra.blueprint_run` sẵn có).
- **Chi tiết app (`/apps/:id`)**: mọi run (link sang `/runs/:id`), danh sách blueprint (link mở
  thẳng tab Blueprint), **lessons quá khứ đã áp vào app** (gom `v_run_learning` cross-run, một
  lesson bơm vào N run hiện MỘT dòng với N phán quyết) và **lessons app sinh ra mới**
  (observation `first_seen`).
- `RunDetail` nhận `?tab=blueprint|learning` để deep-link từ trang Apps.
- **KHÔNG cần migration** — toàn bộ đọc từ bảng/view sẵn có (`apps`, `runs` embed,
  `v_run_learning` 0006, `lesson_observations`, `blueprint_files` qua tab run).

## 3.8.0 — 2026-07-26 (đi cùng AF v3.8 · Learning Loop v0 · DB schema_version=6)

**Tab "Learning" trong RunDetail** (`/runs/:id`) — hậu kiểm vòng học của từng run:
- Bảng lessons đã bơm vào run (đọc view **`v_run_learning`**, migration 0006) với badge disposition:
  `applied` (xanh) / `contradicted` (đỏ) / `not relevant` (xám) / **`MISSING` (vàng — run chưa qua được
  `run-finish`)**, kèm banner cảnh báo khi còn lesson chưa định đoạt.
- Section "Lesson mới sinh từ run này" (observation `first_seen`, embed lessons).
- Console CHỈ hiển thị — disposition là việc của agent qua CLI (`af_db insert lesson_observations`),
  cùng nguyên tắc phân quyền với graduate (web quyết định, CLI thực thi).

Kèm theo (không cần sửa code — tự sáng đèn khi pipeline v3.8 ghi dữ liệu):
- 4 ô KPI học tập ở Dashboard (`retrievals`/`lesson_observations`) hết cảnh "toàn số 0".
- `v_lesson_dead` (Lessons → tab dead) bắt đầu có ý nghĩa khi retrievals tích luỹ.

Chi tiết cơ chế phía framework: `app-factory/RELEASE.md` § v3.8.

## 1.0.0 → 1.0.3 — 2026-07 (dòng version trước khi đồng bộ AF)

Đã phát hành qua release script (`scripts/release.mjs`, tag `vX.Y.Z` → GitHub Action deploy Vercel):
hạ tầng versioning + deploy Vercel (v1.0.0/v1.0.1), version-check UI ở Login/Shell, đổi mật khẩu
user (Users tab), MIME/base64 cho blueprint viewer, pnpm workflow (v1.0.2), fix env Vercel (v1.0.3).
**3.8.0 nhảy semver từ 1.0.3 là CHỦ ĐÍCH** — từ mốc này version AFC đồng bộ theo version AF.

## Trước 1.0.0

Các mốc chính nằm trong lịch sử git: dựng SPA (Vite/React/TS + supabase-js, RLS + publishable key),
trang Lessons với cổng duyệt graduate, Runs/RunDetail (Timeline), Bugs/Libraries/Tags/Users,
Blueprint web viewer (bảng `blueprint_files`).

## Ghi chú xoá tag (luật release note: xoá tag phải ghi lại)

- **`v3.8` (AFC) — ĐÃ XOÁ 2026-07-26**: tag đẩy nhầm trong lần push bị reject (trỏ commit tiền-rebase
  mồ côi `81ebde3`, thiếu các fix 1.0.x). Bản thay thế chính thức: **`v3.8.0` @ `a634b66`**.
