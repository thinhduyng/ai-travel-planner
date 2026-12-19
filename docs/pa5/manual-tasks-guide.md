# Hướng dẫn các phần phải thực hiện thủ công cho PA#5

Tài liệu này liệt kê những việc team phải tự thao tác, tự xác nhận hoặc tự cung cấp quyền truy cập. Đây là các việc không thể thay thế hoàn toàn bằng code hoặc bằng việc viết tài liệu.

## Nguyên tắc

- Chỉ ghi nhận những gì đã thực sự kiểm tra trên deployment.
- Không tự tạo số liệu về thời gian, cost, logs, alert, incident hoặc điểm số.
- Không hiển thị password, API key, database URL, Secret Manager value, session token hoặc dữ liệu cá nhân trong video/log được nộp.
- Dùng tài khoản marking riêng, không dùng password thật của thành viên.
- Giữ deployment đúng commit `pa5` hoạt động hết marking window.
- Nếu một tính năng chưa hoạt động, ghi là chưa hoàn thành thay vì dựng bằng chứng giả.

---

## 1. Chuẩn bị release cuối

### 1.1. Kiểm tra code và tài liệu

Trước khi deploy, kiểm tra team đã có hoặc đã cập nhật:

- [ ] `PA5.md`
- [ ] `SELF_ASSESSMENT_REPORT.md`
- [ ] `AI-LOG.md`
- [ ] `docs/manual-vs-agent.md`
- [ ] `docs/postmortem/<YYYY-MM-DD>-<slug>.md`
- [ ] `docs/pa5/video-walkthrough.md`
- [ ] `.gitignore` có `ACCESS.md`
- [ ] `ACCESS.md` không được tracked hoặc commit

Kiểm tra các file không chứa:

- password thật
- API key
- database credential
- Secret Manager value
- session token
- email hoặc tên thật không cần thiết
- placeholder chưa thay thế như `<VIDEO_URL>` hoặc `<COMMIT_SHA>`

### 1.2. Chạy kiểm tra local

Từ thư mục gốc repository, chạy:

```bash
make check
```

Kiểm tra thêm frontend nếu cần:

```bash
cd web
npm run build
```

Lưu lại:

- thời điểm chạy
- commit đang kiểm tra
- kết quả pass/fail
- lỗi nếu có

Nếu Windows gặp lỗi ThreadSanitizer allocation error, không được sửa hoặc tắt race test chỉ để làm pass. Chờ CI Ubuntu xác nhận quality gate và ghi rõ local check nào chưa chạy được.

### 1.3. Push release lên `main`

Workflow deploy hiện tại chạy sau CI thành công trên push vào `main`. Nó không deploy trực tiếp khi chỉ push tag `pa5`.

Team phải:

1. Đưa code cuối vào branch/PR.
2. Review và merge PR vào `main`.
3. Chờ CI hoàn tất.
4. Xác nhận CI pass.
5. Chờ Deploy workflow hoàn tất.
6. Không chỉnh sửa thêm commit sau khi đã xác nhận release cuối, trừ khi bắt đầu lại quy trình.

---

## 2. Kiểm tra Google Cloud Run production

Production hiện được cấu hình theo `.github/workflows/deploy.yml`:

- **Project:** `atp-travel-planner-14245`
- **Service:** `ai-travel-planner`
- **Region:** `asia-southeast1`
- **Registry:** Artifact Registry
- **Trigger:** CI thành công sau push vào `main`

### 2.1. Kiểm tra deployment

Trong GitHub Actions:

- [ ] CI của commit release pass.
- [ ] Deploy workflow pass.
- [ ] Image được build bằng đúng commit SHA.
- [ ] Cloud Run revision mới đã được tạo.
- [ ] Traffic đang trỏ đến revision mới.

Trong Google Cloud Console hoặc công cụ tương đương:

- [ ] Service `ai-travel-planner` đang ở trạng thái healthy.
- [ ] URL mở được bằng HTTPS.
- [ ] Revision đang chạy khớp với commit SHA release.
- [ ] Database connection hoạt động.
- [ ] Model configuration hoạt động.
- [ ] Weather configuration hoạt động.
- [ ] `PUBLIC_ORIGIN` đúng public origin.
- [ ] Secret Manager bindings còn tồn tại.
- [ ] Không có secret nào bị bake vào Docker image hoặc browser bundle.

Ghi lại vào notes riêng:

```text
Public URL:
Commit SHA:
Cloud Run revision:
Image:
Deployment time:
CI run URL:
Deploy run URL:
```

### 2.2. Kiểm tra health và version

Mở health endpoint:

```text
<production-url>/health
```

Kiểm tra:

- response thành công
- không có stack trace
- không có credential trong response

Mở version endpoint hoặc footer nếu project đã implement. Xác nhận version hiển thị đúng commit được tag `pa5`.

Nếu chưa có version endpoint/footer, phải ghi nhận hạn chế này trong `PA5.md` thay vì tuyên bố đã đáp ứng.

### 2.3. Kiểm tra rollback

Trước khi release, ghi lại image SHA hoặc revision trước đó. Trong `PA5.md`, ghi cách rollback về image cũ.

Không thực hiện rollback trên production nếu không cần thiết. Chỉ cần xác nhận image/revision cũ vẫn tồn tại và câu lệnh rollback là chính xác.

---

## 3. Chuẩn bị tài khoản marking

Tạo hoặc provision các tài khoản riêng cho marking:

- [ ] Member chính.
- [ ] Member thứ hai.
- [ ] Business account.
- [ ] Admin account.
- [ ] Tài khoản đọc observability, nếu công cụ yêu cầu login riêng.

### 3.1. Kiểm tra từng tài khoản

Với từng role:

1. Đăng nhập trên deployment production.
2. Xác nhận đúng quyền của role.
3. Đăng xuất.
4. Đăng nhập lại bằng tài khoản khác.
5. Không dùng lại session của role trước để kết luận role mới hoạt động.

Kiểm tra riêng member thứ hai vì rubric yêu cầu account này cho invitation và editing together.

### 3.2. Tạo `ACCESS.md`

Tạo `ACCESS.md` local, không commit, chứa:

- public application URL
- member account
- second member account
- business account
- admin account
- observability read-only URL
- observability read-only account
- hướng dẫn đăng nhập tối thiểu

Không ghi API key hoặc secret production vào `ACCESS.md`.

Xác nhận file vẫn bị ignore:

```bash
git check-ignore -v ACCESS.md
```

Kiểm tra file không xuất hiện trong danh sách file chuẩn bị commit:

```bash
git status --short
```

---

## 4. Kiểm tra các product flow trên deployment

Thực hiện trực tiếp trên public URL, không dùng local server. Ghi một bảng pass/fail kèm thời gian và account đã dùng.

### 4.1. Place detail

- [ ] Mở Explore.
- [ ] Tìm một địa điểm.
- [ ] Mở Place Detail.
- [ ] Kiểm tra mô tả.
- [ ] Kiểm tra ảnh/photo area nếu có.
- [ ] Kiểm tra map.
- [ ] Kiểm tra menu và giá.
- [ ] Kiểm tra opening hours/open-at nếu có.

### 4.2. Account và interests

- [ ] Đăng nhập member.
- [ ] Mở Account.
- [ ] Chọn hoặc thay đổi interests.
- [ ] Bấm Save changes.
- [ ] Refresh hoặc mở lại trang để xác nhận dữ liệu được giữ.

### 4.3. Group, invitation và caps

- [ ] Tạo hoặc mở group đã chuẩn bị.
- [ ] Kiểm tra group total cap.
- [ ] Kiểm tra personal cap của member chính.
- [ ] Tạo invitation.
- [ ] Dùng member thứ hai mở invitation.
- [ ] Explicitly join group.
- [ ] Quay lại group bằng member chính và xác nhận member thứ hai xuất hiện.
- [ ] Kiểm tra cap của cả group/member.
- [ ] Không đưa invitation token vào model, log hoặc video.

### 4.4. AI planning

- [ ] Mở New Plan.
- [ ] Chọn date range.
- [ ] Chọn daily start/end hours.
- [ ] Chọn starting place.
- [ ] Chọn AI mode.
- [ ] Ghi thời điểm bắt đầu request.
- [ ] Ghi run ID nếu hệ thống hiển thị hoặc log lại.
- [ ] Chờ candidates.
- [ ] Pin hoặc remove candidate.
- [ ] Hiển thị Confirmation 1.
- [ ] Confirm candidates.
- [ ] Chờ schedule.
- [ ] Kiểm tra stops, times, travel, menu items, totals và validation.
- [ ] Chỉnh sửa ít nhất một chi tiết.
- [ ] Kiểm tra kết quả validation sau edit.
- [ ] Hiển thị Confirmation 2/review.
- [ ] Bấm Save rõ ràng.
- [ ] Mở saved plan.
- [ ] Xác nhận group member có thể xem saved plan sau Save.

### 4.5. Manual mode

- [ ] Mở New Plan lần nữa.
- [ ] Chọn Manual mode.
- [ ] Chọn places thủ công.
- [ ] Đi qua cùng draft review/validation flow.
- [ ] Thực hiện một edit nếu phù hợp.
- [ ] Save thủ công một plan hợp lệ nếu request đã chuẩn bị.
- [ ] Xác nhận manual mode cũng dùng validation trước Save.

### 4.6. Các mục rubric cần kiểm tra riêng

Chỉ đánh dấu pass nếu deployment thực sự có UI và flow hoàn chỉnh:

- [ ] Want-to-go place.
- [ ] Check-in.
- [ ] Visit map.
- [ ] Review bị từ chối khi chưa check-in.
- [ ] Review được chấp nhận sau check-in.
- [ ] Rain/public holiday được tính đến trong plan.
- [ ] Hai account cùng edit schedule và có conflict warning.
- [ ] Report stop closed/wrong price.
- [ ] Report xuất hiện trong report list và liên kết run log.
- [ ] Member moment post.
- [ ] Business promotional post.
- [ ] Admin approval.
- [ ] Likes và comments.
- [ ] Travel companion opt-in.
- [ ] Match score.
- [ ] Block và report.

Nếu chưa có flow nào, ghi rõ `Not implemented` hoặc `Not verified` trong bảng tự đánh giá. Không dùng source code hoặc screenshot code để thay cho product test.

---

## 5. Thực hiện agent run cho criterion 3

Đây là run phải dùng cho walkthrough và evidence observability.

### 5.1. Trước khi chạy

Chuẩn bị:

- một group có ít nhất các member cần thiết
- một request hợp lệ
- date/time hợp lệ
- starting place hợp lệ
- budget/caps không làm plan chắc chắn fail
- model API configuration hoạt động

Ghi thời điểm trước khi bấm bắt đầu:

```text
Run purpose: PA5 walkthrough / criterion 3
Request ID:
Group ID:
Account role:
Start time:
Timezone: Asia/Ho_Chi_Minh
```

### 5.2. Trong khi chạy

- [ ] Ghi run ID.
- [ ] Ghi thời điểm bắt đầu và kết thúc.
- [ ] Không refresh hoặc bấm lại nhiều lần nếu chưa biết request trước đã kết thúc.
- [ ] Không sửa log hoặc xóa run thất bại.
- [ ] Ghi nhận retry/repair nếu UI hoặc logs hiển thị.
- [ ] Ghi nhận validation violations nếu có.
- [ ] Ghi nhận run bị dừng do 12 calls hoặc 90 seconds nếu xảy ra.
- [ ] Sau khi schedule hợp lệ, Save bằng thao tác rõ ràng.

### 5.3. Sau khi chạy

Trong công cụ observability, xác nhận:

- [ ] Tìm được mọi log line bằng một `run_id`.
- [ ] Log có level, timestamp, service và run ID.
- [ ] Trace mở được.
- [ ] Trace có từng tool call riêng.
- [ ] Tool call có duration.
- [ ] Tool structure validity được ghi nhận.
- [ ] Model calls có model name.
- [ ] Model calls có token count hoặc cost.
- [ ] Repair rounds xuất hiện nếu có.
- [ ] Final validator run xuất hiện.
- [ ] Không có name, email, account ID, credentials, API key hoặc raw personal prompt trong log.

Chụp hoặc lưu URL evidence của:

- log query
- trace
- dashboard
- SLO
- fired alert history

Không cần quay toàn bộ dashboard trong video, nhưng grader phải có quyền read-only để tự mở và kiểm tra.

---

## 6. Kiểm tra dashboard, SLO và alert

Dashboard hoặc observability tool phải hiển thị được:

- plans per hour
- plan duration p50
- plan duration p90
- tỷ lệ tool calls có structure đúng
- repair rounds
- validator-blocked violations
- runs dừng bởi 12-call limit
- runs dừng bởi 90-second limit
- model errors
- model timeouts
- model spend so với spending cap

### 6.1. Kiểm tra SLO

Ghi rõ SLO trong `PA5.md`, ví dụ:

> Ít nhất 90% production plans được trả về trong vòng 60 giây.

Kiểm tra:

- [ ] SLO query có dữ liệu.
- [ ] Alert rule tồn tại.
- [ ] Alert condition có thể fire.
- [ ] Alert đã fired ít nhất một lần nếu rubric yêu cầu.
- [ ] Alert history có timestamp.
- [ ] Timestamp alert khớp với log/metric evidence.

Không bịa alert history. Nếu alert chưa từng fire, ghi đúng sự thật và chấp nhận giới hạn điểm.

---

## 7. Thực hiện 10 request cho manual-versus-agent

Tạo bảng dữ liệu cho 10 request. Có thể lấy từ dev set hoặc tự viết, nhưng phải ghi nguồn.

### 7.1. Thông tin cần có cho mỗi request

- request ID
- nguồn: dev set hoặc team-authored
- dates
- daily hours
- starting point
- budget
- group
- người thực hiện
- người đó đã thấy request trước chưa
- mode chạy trước: Agent hoặc Manual
- run ID Agent
- run ID Manual
- raw event lines Agent
- raw event lines Manual
- agent duration từ event open → Save
- manual duration từ event open → Save
- violations bị validator block
- số lần user edit agent schedule trước Save
- kết quả Save

### 7.2. Quy tắc chạy

- Chạy cả Agent và Manual cho mọi request.
- Luân phiên mode chạy trước:
  - request 1: Agent trước
  - request 2: Manual trước
  - request 3: Agent trước
  - tiếp tục luân phiên.
- Không dùng stopwatch làm nguồn timing chính.
- Timing phải lấy từ event/log/metric của hệ thống.
- Không xóa run fail; ghi rõ run fail và nguyên nhân.
- Dùng cùng dữ liệu request cho hai mode.
- Ghi rõ nếu người thực hiện đã biết request trước.

### 7.3. Tính kết quả

Với mỗi request:

```text
ratio = agent_time / manual_time
```

Sau đó tính median của 10 ratio.

Kết luận:

```text
Đạt mục tiêu nếu median <= 0.5
Không đạt nếu median > 0.5
```

Nếu agent chậm hơn hoặc cần nhiều edit hơn ở một request, phải ghi request đó và giải thích nguyên nhân. Kết quả không đạt vẫn được báo cáo trung thực.

### 7.4. Chuẩn bị cho grader lặp lại

Chọn một request dễ tái lập. Ghi lại:

- request ID
- các input chính
- deployment commit
- account dùng
- khoảng thời gian chạy
- cách tìm run trong logs

Grader sẽ chạy lại một request ở cả hai mode và tìm hai runs trong logs.

---

## 8. Chọn và ghi incident post-mortem

Chọn một incident có thật trong:

- production
- staging
- CI
- test run
- fault-injection rehearsal được ghi rõ là rehearsal ngay câu đầu

Không dùng incident bịa.

Thu thập bằng chứng:

- log lines
- alert
- Git commit
- pull request
- CI run
- test output
- problem report
- message hoặc timestamp liên quan

Post-mortem phải có:

1. Summary.
2. Impact: ai bị ảnh hưởng, bao nhiêu người, trong bao lâu, có ai thấy schedule sai không.
3. Timeline có timezone và evidence cho từng entry.
4. Detection: phát hiện bằng cách nào, sau bao lâu, alert hiện tại có bắt được không.
5. Root cause: cơ chế kỹ thuật thực sự gây lỗi.
6. Fix: commit/PR và cách kiểm tra fix.
7. Follow-up: owner và status cho từng action.

Ít nhất:

- một follow-up đã hoàn thành
- một follow-up thay đổi test, validator, metric hoặc alert/detection

Kiểm tra mọi timestamp trong post-mortem khớp với git history và logs.

---

## 9. Quay video walkthrough

Rubric yêu cầu:

- một video quay liên tục
- dài không quá 12 phút
- quay sau khi tag `pa5`
- có product flows của criterion 2
- có một agent run cho group
- link được ghi trong `PA5.md`

### 9.1. Nội dung tối thiểu nên quay

1. Public Cloud Run URL.
2. Home/Explore.
3. Một Place Detail với menu, giá và map.
4. Login và profile interests.
5. Group, members, cap và invitation nếu hoạt động.
6. Trip Setup với AI và Manual mode.
7. Agent candidates.
8. Confirmation lần một.
9. Schedule và validation.
10. Một schedule edit.
11. Confirmation lần hai và explicit Save.
12. Saved plan.
13. Manual mode ngắn gọn.
14. Nếu còn thời gian: 30–60 giây log/trace/dashboard với run ID.

### 9.2. Quy tắc khi quay

- Dùng production URL, không dùng localhost.
- Không chuyển qua deployment khác giữa video.
- Không lộ password, API key, token hoặc dữ liệu cá nhân.
- Không trình diễn tính năng chưa hoạt động như thể đã hoàn thành.
- Không bấm Save trước khi đã trình diễn các bước confirmation/review cần thiết.
- Giữ video dưới 12 phút, nên nhắm 10–11 phút.
- Nếu dùng Playwright, vẫn phải xem lại video bằng mắt.
- Playwright không thay thế việc team xác nhận video không bị lộ thông tin nhạy cảm.

### 9.3. Sau khi quay

- [ ] Xem hết video.
- [ ] Xác nhận chỉ có một recording liên tục.
- [ ] Xác nhận thời lượng dưới 12 phút.
- [ ] Xác nhận URL production xuất hiện ở đầu video.
- [ ] Xác nhận agent run xuất hiện.
- [ ] Xác nhận cả hai confirmation points xuất hiện.
- [ ] Xác nhận Save xảy ra sau review.
- [ ] Xác nhận không lộ secret hoặc password.
- [ ] Upload video ở chế độ grader có thể truy cập.
- [ ] Ghi URL, duration, timestamp và commit vào `PA5.md`.

---

## 10. Hoàn thiện các file submission

### 10.1. `PA5.md`

Phải có:

- public URL
- version endpoint/footer
- Cloud Run project/service/region
- cách deploy
- cách rollback
- cấu hình environment ở đâu, không ghi secret value
- các product-owner cut và link quyết định
- link observability tools
- SLO
- alert
- link `docs/manual-vs-agent.md`
- link post-mortem
- link video walkthrough

### 10.2. `docs/manual-vs-agent.md`

Phải có đủ 10 request, hai mode cho mỗi request, raw event lines, timing từ hệ thống, violations, edit count, thứ tự luân phiên và median ratio.

### 10.3. Post-mortem

Phải có đủ bảy section và evidence khớp với logs/commits.

### 10.4. `AI-LOG.md`

Entry PA5 phải ghi:

- tool đã dùng
- task được yêu cầu
- phần giữ lại
- phần đã thay đổi và check/review bắt được
- phần bị từ chối
- model production
- spending cap
- dữ liệu được gửi ra ngoài
- measured cost per plan

### 10.5. `SELF_ASSESSMENT_REPORT.md`

Có một row cho mỗi criterion:

1. Public deployment.
2. Remaining scope.
3. Logs, metrics and traces.
4. Agent against manual mode.
5. Incident post-mortem.
6. `AI-LOG.md`.

Mỗi row phải có:

- điểm tự đánh giá
- evidence cụ thể
- link/path/commit/log range tương ứng

Thêm phần ngắn về những gì team chưa hoàn thành. Không tự đánh giá cao hơn evidence thực tế.

---

## 11. Tag release cuối

Chỉ tag sau khi Cloud Run đã chạy đúng commit cuối.

Quy trình:

1. Fetch `main`.
2. Xác nhận commit local trùng commit production.
3. Xác nhận Cloud Run revision/image khớp commit đó.
4. Tạo tag `pa5` trỏ vào đúng commit.
5. Push tag.

Ví dụ:

```bash
git fetch origin main
git checkout main
git pull origin main
git tag pa5 <verified-deployed-commit-sha>
git push origin pa5
```

Không tạo tag trên commit chưa deploy. Không sửa commit sau khi tag mà không lặp lại deploy và verification.

---

## 12. Audit trước khi đóng gói

Chạy checklist cuối:

- [ ] Cloud Run đang healthy.
- [ ] URL HTTPS hoạt động.
- [ ] CI và Deploy pass.
- [ ] `pa5` trỏ đúng commit đang chạy.
- [ ] Version endpoint/footer đúng hoặc hạn chế đã ghi rõ.
- [ ] Video URL truy cập được.
- [ ] Video dưới 12 phút.
- [ ] `PA5.md` đủ links.
- [ ] `SELF_ASSESSMENT_REPORT.md` đủ sáu criteria.
- [ ] Tổng điểm trong report khớp tên file zip.
- [ ] Manual-versus-agent có đủ 10 request.
- [ ] Post-mortem có evidence thật.
- [ ] `AI-LOG.md` có entry PA5.
- [ ] `ACCESS.md` không bị commit.
- [ ] Không có secret trong files được commit.
- [ ] Các product feature chưa làm được đã ghi trung thực.
- [ ] Observability read-only access hoạt động.
- [ ] Deployment sẽ được giữ đến hết marking window.

Kiểm tra file đang tracked:

```bash
git status --short
git ls-files ACCESS.md
```

Lệnh thứ hai không được in ra `ACCESS.md`.

---

## 13. Đóng gói và nộp

Zip phải chứa repository bao gồm `.git`, theo format:

```text
<StudentID1>-<StudentID2>-<StudentID3>_<total>.zip
```

Trong đó:

- Student IDs được sắp xếp tăng dần.
- `<total>` khớp tổng điểm trong `SELF_ASSESSMENT_REPORT.md`.
- `ACCESS.md` được đưa vào zip nhưng không được commit.
- Repository public.
- Deployment vẫn online trong marking window.

Trước khi upload, mở zip và kiểm tra:

- `PA5.md` có trong zip.
- `SELF_ASSESSMENT_REPORT.md` có trong zip.
- `AI-LOG.md` có trong zip.
- `docs/manual-vs-agent.md` có trong zip.
- post-mortem có trong zip.
- `ACCESS.md` có trong zip nhưng không nằm trong git history.
- Không có `.env`, API key hoặc secret thật.

## Việc cần làm ngay

1. Kiểm tra CI, Deploy và Cloud Run revision.
2. Tạo bảng pass/fail cho product flows.
3. Chạy một agent run có `run_id` và kiểm tra logs/trace.
4. Chuẩn bị 10 request cho hai mode.
5. Chọn incident có evidence thật.
6. Chuẩn bị tài khoản marking và `ACCESS.md` local.
7. Quay video sau khi release đã tag `pa5`.
8. Hoàn thiện tài liệu, audit và đóng gói.
