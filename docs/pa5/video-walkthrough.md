# Kịch bản quay video walkthrough PA#5

## Mục đích

Đây là kịch bản và checklist cho video walkthrough bắt buộc của PA#5.

Rubric yêu cầu **một video quay màn hình liên tục, dài không quá 12 phút**, được quay **sau khi commit đã được tag `pa5`**. Link video phải được đưa vào `PA5.md`.

Video cần trình diễn deployment production công khai và một lần chạy agent cho một group. Video là bằng chứng cho phần walkthrough sản phẩm, đồng thời là phương án dự phòng nếu deployment không hoạt động trong thời gian chấm.

## Quy tắc về tính chính xác

Chỉ trình diễn những hành vi thực sự hoạt động trên deployment production đã tag. Không tuyên bố một tính năng là hoàn tất chỉ vì nó xuất hiện trong rubric hoặc trong kế hoạch. Nếu một tính năng còn thiếu, không dựng flow giả: nói ngắn gọn rằng tính năng đó chưa được trình diễn và ghi nhận là chưa hoàn thành trong `PA5.md` và `SELF_ASSESSMENT_REPORT.md`.

## Các route và màn hình đã xác nhận trong repo

Web application hiện có các route sau:

- `/` — Trang chủ.
- `/explore` — Khám phá/tìm kiếm địa điểm.
- `/places/:id` — Chi tiết địa điểm.
- `/account` — Đăng nhập và hồ sơ/sở thích.
- `/groups` — Groups, drafts và saved plans.
- `/groups/:groupId` — Chi tiết group, giới hạn chi tiêu, lời mời, drafts và saved plans.
- `/groups/:groupId/new` — Thiết lập chuyến đi với AI hoặc Manual mode.
- `/drafts/:draftId` — Xác nhận candidates, tạo lịch, review, chỉnh sửa và Save.
- `/groups/:groupId/plans/:planId` — Saved plan được chia sẻ.

Deployment URL được ghi trong `README.md` là:

```text
https://ai-travel-planner-811732902604.asia-southeast1.run.app
```

Hãy kiểm tra lại URL và version đang chạy trước khi quay. Không mặc định rằng URL hoặc commit hiện tại vẫn đúng.

## Trước khi quay

Hoàn thành các kiểm tra sau trước khi bấm Record:

- [ ] Bản release cuối đã được deploy lên Cloud Run.
- [ ] CI của commit release cuối đã pass.
- [ ] Deploy workflow đã pass.
- [ ] Cloud Run đang phục vụ đúng commit release cuối.
- [ ] Commit release cuối đã được tag `pa5`.
- [ ] Public URL mở được qua HTTPS.
- [ ] Version endpoint hoặc footer hiển thị commit `pa5`, nếu đã implement.
- [ ] Các tài khoản marking hoạt động.
- [ ] Tài khoản member chính đăng nhập được.
- [ ] Có tài khoản member thứ hai nếu cần trình diễn group flow.
- [ ] Database kết nối được.
- [ ] Cấu hình model agent hoạt động trên production.
- [ ] Zoom trình duyệt dễ đọc, nên dùng 100–125%.
- [ ] Đã ẩn notification, tin nhắn riêng, tab không liên quan, credentials, API keys và dữ liệu cá nhân.
- [ ] Screen recorder thu được hình ảnh và âm thanh rõ ràng.
- [ ] Có group hoặc dữ liệu test đã chuẩn bị sẵn để không mất thời gian setup trong video.
- [ ] Request chuyến đi được chọn phù hợp với catalog, giờ mở cửa, ngân sách và dữ liệu thời tiết.
- [ ] Đồng hồ trình duyệt và timestamp hiển thị theo timezone đã biết, tốt nhất là giờ Việt Nam.

Không hiển thị `ACCESS.md`, password, API key, giá trị Secret Manager, database URL hoặc credentials riêng của công cụ observability trong video.

## Cách chuẩn bị quay

Dùng một video quay liên tục với bố cục sau:

- Cửa sổ trình duyệt hiển thị public Cloud Run URL.
- Có thể dùng cửa sổ/tab riêng thứ hai, nhưng không được để lộ credentials.
- Khi mở deployment lần đầu, giữ thanh địa chỉ hiển thị trong thời gian ngắn để thấy rõ public HTTPS URL.
- Không chuyển sang local server trong video.
- Không dừng rồi ghép nhiều video thành một.
- Tổng thời lượng phải dưới 12 phút. Nên nhắm khoảng 10–11 phút để có thời gian dự phòng.

## Kịch bản theo thời gian — tối đa 12 phút

| Thời gian | Phần | Nội dung cần trình diễn |
|---|---|---|
| 0:00–0:30 | Xác định deployment | Public HTTPS URL, trang chủ, version/commit nếu có. Nói đây là bản Cloud Run đã tag `pa5`. |
| 0:30–1:30 | Tìm kiếm và chi tiết địa điểm | Mở Explore/search, mở một địa điểm, hiển thị mô tả, khu vực ảnh nếu có, bản đồ và giá menu. |
| 1:30–2:15 | Hồ sơ tài khoản | Mở Account, đăng nhập nếu cần, hiển thị tài khoản và interests, lưu hồ sơ. |
| 2:15–3:15 | Group và giới hạn chi tiêu | Mở/tạo group đã chuẩn bị, hiển thị members, group cap và personal cap. Hiển thị invitation nếu đang hoạt động. |
| 3:15–4:00 | Thiết lập chuyến đi | Mở New Plan, hiển thị dates, giờ bắt đầu/kết thúc mỗi ngày, starting place và cả AI/Manual mode. Chọn AI cho flow chính. |
| 4:00–5:15 | Agent tạo candidates | Bắt đầu yêu cầu tạo candidates. Hiển thị trạng thái draft riêng tư và màn hình chờ. Khi candidates xuất hiện, hiển thị danh sách/bản đồ rồi pin hoặc remove một candidate. |
| 5:15–5:45 | Confirmation 1 | Hiển thị tổng kết candidates rồi bấm hành động confirm-and-schedule rõ ràng. Không bỏ qua màn hình này. |
| 5:45–6:45 | Agent tạo schedule | Hiển thị màn hình chờ agent lần hai, sau đó hiển thị schedule được tạo và kết quả validator phía server. Nếu UI không hiện run ID, ghi run ID và thời gian trong bằng chứng observability bằng văn bản. |
| 6:45–7:45 | Chỉnh sửa schedule | Thực hiện một chỉnh sửa nhỏ, chẳng hạn đổi giờ stop hoặc remove/add stop. Hiển thị validation và thông tin chi tiêu được tính lại. Nếu có thể, giữ edit ở trạng thái hợp lệ. |
| 7:45–8:30 | Confirmation 2 và Save | Hiển thị màn hình review, hành động Save/share rõ ràng và kết quả saved plan. Nói rõ draft vẫn riêng tư trước khi Save. |
| 8:30–9:00 | Saved plan được chia sẻ | Mở saved plan từ group page hoặc saved-plan route. Hiển thị stops, thời gian, map/route và tổng tiền. |
| 9:00–10:00 | Manual mode | Bắt đầu trip đã chuẩn bị khác hoặc dùng manual draft đã chuẩn bị. Hiển thị Manual mode, chọn địa điểm thủ công, đi qua cùng review/validator flow và cho thấy Save là hành động rõ ràng. Không mất thời gian tạo full plan thứ hai nếu deployment không kịp trong video. |
| 10:00–11:00 | Hành vi an toàn | Hiển thị một hành vi privacy/validation an toàn, như private-draft notice, confirmation bắt buộc, edit không hợp lệ bị từ chối hoặc Save validation message. Không cố tình publish một plan không hợp lệ. |
| 11:00–12:00 | Kết thúc và bằng chứng | Quay lại saved plan hoặc group page. Nói run ID/thời gian của agent run và vị trí link logs/trace/dashboard trong `PA5.md`. Dừng trước phút thứ 12. |

## Kịch bản thao tác chi tiết

### 1. Xác nhận deployment production

1. Mở Cloud Run HTTPS URL đã kiểm tra.
2. Chờ app tải xong.
3. Giữ URL hiển thị trong thời gian ngắn.
4. Hiển thị footer hoặc version endpoint nếu có.
5. Nói:

   > Đây là deployment production trên Google Cloud Run của bản release `pa5`. Commit release và bằng chứng deployment được liên kết trong `PA5.md`.

Không đọc commit hash nếu trang hoặc bằng chứng deployment đã kiểm tra không hiển thị hash đó.

### 2. Hiển thị Explore và chi tiết địa điểm

1. Mở **Explore**.
2. Dùng search hoặc filter category/district/price đang hiển thị.
3. Mở một địa điểm có catalog data đầy đủ.
4. Hiển thị nhanh:
   - tên và mô tả địa điểm
   - khu vực ảnh hoặc photo nếu có
   - bản đồ/vị trí
   - menu items và giá
   - giờ mở cửa hoặc open-at nếu có
5. Nói:

   > Dữ liệu địa điểm, giá menu và thông tin bản đồ được lấy từ shared catalog. Giá được application hiển thị thay vì tự tính trong browser.

Chỉ nói câu này nếu màn hình thực tế thể hiện đúng và deployment hoạt động bình thường.

### 3. Hiển thị tài khoản và interests

1. Mở **Account**.
2. Đăng nhập bằng tài khoản member đã chuẩn bị nếu session chưa hoạt động.
3. Hiển thị trạng thái đã đăng nhập.
4. Chọn một hoặc hai interests hoặc hiển thị interests hiện có.
5. Bấm **Save changes**.
6. Hiển thị trạng thái lưu thành công.

Không đọc password thành tiếng và không để password xuất hiện trong video.

### 4. Hiển thị group, members và caps

1. Mở **Groups**.
2. Mở group đã chuẩn bị hoặc chỉ tạo group mới nếu không tốn nhiều thời gian.
3. Hiển thị:
   - group identifier/name
   - danh sách members
   - group budget/cap
   - personal cap của member đang đăng nhập
4. Nếu control invite đang hoạt động, mở invite control và hiển thị UI tạo link nhưng không để lộ token trong video.
5. Nếu tài khoản thứ hai đã join, hiển thị member thứ hai trong danh sách.

Không tuyên bố tài khoản thứ hai đã join nếu danh sách member không xác nhận điều đó.

### 5. Thiết lập AI trip

1. Bấm **Create new plan** hoặc nút planning tương đương trong group.
2. Ở Trip Setup, hiển thị:
   - date range
   - daily start time
   - daily end time
   - starting place
   - AI/Manual mode selector
3. Chọn **AI**.
4. Dùng request hợp lệ đã chuẩn bị.
5. Nói:

   > Tôi đang bắt đầu tạo AI plan cho group này. Draft vẫn riêng tư cho đến khi người dùng thực hiện Save rõ ràng.

6. Bắt đầu request.

### 6. Quay màn hình chờ agent đầu tiên và candidates

1. Giữ màn hình agent progress hiển thị vài giây.
2. Hiển thị elapsed time và giới hạn 90 giây nếu có.
3. Khi candidates xuất hiện, hiển thị số lượng candidate và candidate cards/map.
4. Pin hoặc remove một candidate.
5. Đảm bảo trạng thái đã chọn được phản ánh rõ trên UI.

Không hiển thị model prompts riêng tư, API responses, account identifiers hoặc credentials.

### 7. Quay candidate confirmation

1. Scroll đến khu vực candidate confirmation nếu cần.
2. Hiển thị số lượng pinned và removed.
3. Hiển thị private-draft notice.
4. Bấm hành động **Confirm and schedule** rõ ràng.
5. Chưa được bấm Save ở bước này.

Nói:

> Confirmation lần một chấp nhận lựa chọn candidates. Draft vẫn là draft riêng tư và chưa được chia sẻ cho group.

### 8. Quay quá trình tạo schedule và review

1. Hiển thị màn hình chờ agent lần hai.
2. Khi schedule tải xong, hiển thị:
   - stops và thời gian
   - travel gaps hoặc route map nếu có
   - menu items đã chọn
   - tổng tiền của member/group
   - validation status hoặc violations
3. Không che giấu violation thật. Nếu plan không hợp lệ, hiển thị thông báo đó và dùng một run hợp lệ đã chuẩn bị cho phần Save cuối.

### 9. Chỉnh sửa schedule

1. Thực hiện một edit có kiểm soát bằng các control hiện có:
   - đổi giờ một stop, hoặc
   - remove một stop, hoặc
   - add một stop nếu UI và validator hỗ trợ.
2. Bấm nút hoàn tất edit.
3. Chờ server trả kết quả.
4. Hiển thị version/result hoặc validation status đã cập nhật.
5. Giữ edit nhỏ để plan vẫn hợp lệ.

Nếu deployment hiển thị conflict, hãy trình diễn conflict warning thay vì tự động retry hoặc che giấu nó.

### 10. Save rõ ràng

1. Hiển thị trạng thái review cuối.
2. Xác nhận validation và budget result đang hiển thị.
3. Bấm hành động **Save and share** rõ ràng.
4. Chờ response thành công.
5. Hiển thị saved-plan screen hoặc saved state.

Nói:

> Đây là hành động Save rõ ràng. Schedule chỉ được chia sẻ sau khi Save thành công; các trạng thái candidates và schedule trước đó vẫn là private drafts.

Không tuyên bố schedule đã được publish trước hành động này.

### 11. Hiển thị saved plan

1. Mở saved plan từ group page hoặc saved-plan link.
2. Hiển thị saved stops, schedule, totals và map/route nếu có.
3. Nếu còn thời gian, quay lại group page để cho thấy saved plan thuộc về group.

### 12. Trình diễn Manual mode

1. Mở lại **Create new plan** hoặc dùng manual-mode draft đã chuẩn bị.
2. Chọn **Manual** mode.
3. Chọn thủ công các địa điểm đã chuẩn bị.
4. Cho thấy manual flow đi đến cùng draft review/edit/validation path.
5. Nếu còn thời gian, Save manual plan hợp lệ một cách rõ ràng.

Không gọi manual mode là agent run. Rubric yêu cầu cả hai mode dùng cùng data và validator, còn agent run là phần trình diễn agent chính trong video.

## Những gì repo hiện tại chưa chứng minh được bằng UI

Qua kiểm tra repo, đã tìm thấy routes/components cho explore, place details, account interests, groups/caps/invites, AI/manual trip setup, candidate confirmation, schedule generation, schedule editing, validation, explicit Save và saved plans.

Các mục rubric sau chưa được xác nhận là có UI/route đã implement trong repo được kiểm tra. Không được trình diễn chúng như tính năng hoàn tất trừ khi đã bổ sung và xác minh trên deployment đã tag:

- Want-to-go places, check-in, visit map và điều kiện review.
- UI weather/public holiday ngoài phần backend weather validation.
- Hai tài khoản cùng edit và hiển thị conflict warning.
- Report stop gắn với run log.
- Member moment posts.
- Business promotional posts và admin approval.
- Likes và comments.
- Travel-companion opt-in, matching, blocking và reporting.
- Observability dashboard, trace viewer hoặc alert history cho người dùng.

Nếu các tính năng này chưa có trên deployment cuối, hãy ghi trung thực trong phần incomplete work của `PA5.md` và `SELF_ASSESSMENT_REPORT.md`. Không thay thế product walkthrough bằng ảnh chụp source code.

## Sau khi quay

1. Xem lại toàn bộ video một lần.
2. Xác nhận video là một recording liên tục và ngắn hơn 12 phút.
3. Xác nhận public HTTPS URL xuất hiện ở phần đầu.
4. Xác nhận agent run và cả hai điểm confirmation đều xuất hiện.
5. Xác nhận Save là hành động rõ ràng và xảy ra sau review.
6. Xác nhận không lộ secrets, password, dữ liệu cá nhân, API keys hoặc private tokens.
7. Upload video ở chế độ unlisted hoặc chế độ graders có thể truy cập.
8. Thêm URL vào `PA5.md` trong phần walkthrough.
9. Ghi lại video URL và thời gian upload trong submission notes.
10. Giữ deployment Cloud Run đã tag hoạt động trong suốt marking window.

## Mẫu phần video trong `PA5.md`

Thay placeholder bằng URL thật:

```md
## Walkthrough recording

Một video quay màn hình liên tục, được quay sau khi tag `pa5`, trình diễn public Cloud Run deployment, các product flow đã xác minh và một agent run cho group:

[Video walkthrough PA5](<UNLISTED_VIDEO_URL>)

Thời lượng: <MM:SS>
Thời gian quay: <YYYY-MM-DD HH:MM timezone>
Commit đã tag: `<PA5_COMMIT_SHA>`
```
