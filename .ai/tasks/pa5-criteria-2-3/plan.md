# PA5 Criteria 2–3 implementation checklist

Branch: `feat/pa5-criteria-2-3`

## Execution order

Thực hiện tuần tự theo thứ tự dưới đây. Không bắt đầu task sau khi acceptance criteria của task trước chưa đạt.

### 0. Baseline và phạm vi

- [x] Xác nhận đang ở branch `feat/pa5-criteria-2-3`.
- [x] Chạy `git status --short` và ghi nhận các thay đổi pre-existing.
- [ ] Không stage `.env`, `marking.env`, `ACCESS.md` hoặc các file ngoài phạm vi.
- [ ] Xác nhận commit nền manual mode: `df28c41`.

**Verify:** `git status --short`, `git log --oneline -5`

### 1. Manual mode correctness

- [x] Lưu planning mode theo draft.
- [x] Manual mode chuyển sang editor, không gọi AI scheduling.
- [x] AI mode vẫn scheduling khi trip hợp lệ.
- [x] Có regression tests.

**Verify:**

```bash
cd web
node --experimental-strip-types --test tests/planningMode.test.ts
npm run typecheck
npm run build
```

**Commit hiện có:** `df28c41 feat(web): preserve manual planning mode`

### 2. Deployment build identity — local portion

- [x] Kiểm tra `Dockerfile` nhận `ARG BUILD_COMMIT` và export `ENV BUILD_COMMIT`.
- [x] Kiểm tra test `/version` cho SHA được cấu hình.
- [x] Kiểm tra test `/version` cho default `unknown`.
- [ ] Build Docker local với SHA giả lập nếu Docker daemon hoạt động.
- [x] Ghi rõ `.github/workflows/deploy.yml` còn cần teammate sửa; không tự sửa file bị policy chặn.

**Verify:**

```bash
go test ./api/internal/server/... -run Version -count=1
```

Optional:

```bash
docker build --build-arg BUILD_COMMIT=test-build-123 -t ai-travel-planner:test .
```

**Blocked externally:** workflow change, deploy, Cloud Run `/version` verification.

### 3. Structured agent lifecycle telemetry

Đây là task tiếp theo để bắt đầu implement local.

#### 3.1 Trace data flow

- [x] Đọc `api/internal/agenthttp/types.go`.
- [x] Đọc `api/internal/agenthttp/handler.go`.
- [x] Đọc `api/internal/agentrunner/runner.go`.
- [x] Đọc `api/internal/drafts/handler.go`.
- [x] Xác định nơi tạo request/run ID, model call, tool call, repair, validation và save.

#### 3.2 RED — viết tests trước production code

- [x] Test log JSON parse được.
- [x] Test event có `service`, `event`, `run_id`.
- [x] Test cùng một request dùng cùng `run_id`.
- [x] Test hai request độc lập có `run_id` khác nhau.
- [x] Test không log prompt, model output, PII, credential hoặc raw tool arguments.
- [x] Test error category chỉ thuộc `rate_limit`, `timeout`, `provider_error`, `validation`, `internal`.
- [x] Chạy test và xác nhận fail vì implementation chưa có.

#### 3.3 GREEN — implementation tối thiểu

- [x] Dùng `log/slog` JSON handler ở server entry point và standard library.
- [x] Tạo `run_id` một lần cho mỗi agent execution.
- [x] Propagate `run_id` qua context/logger cho candidate và schedule HTTP runs.
- [x] Emit các event: start, tool, model, repair, validation, finish; `drafts` dùng shared `internal/telemetry` package để emit `draft_validation` và `draft_saved` mà không tạo import cycle.
- [x] Map lỗi về category chuẩn, không leak raw provider error.
- [x] Giữ nguyên limits: 2 repair rounds, 12 tool calls, 90 seconds.

#### 3.4 Verify

- [x] Chạy focused telemetry tests.
- [x] Chạy toàn bộ backend packages liên quan (`agenthttp`, `agentrunner`, `drafts`).
- [x] Chạy `go test ./...` — toàn bộ backend tests pass.
- [x] Chạy `git diff --check`.
- [x] Kiểm tra toàn bộ feature diff không chứa secret hoặc raw model data; không thấy prompt, raw model output, secret, credential hoặc account ID trong telemetry/UI mới.

**Verify:**

```bash
go test ./api/internal/agenthttp/... ./api/internal/agentrunner/... -count=1
```

### 4. Minimal Criterion 2 frontend slices

Chỉ làm sau khi telemetry backend đã pass.

- [x] Đọc API/DTO và route hiện có cho place activity.
- [x] Đọc API/DTO và route hiện có cho problem reports.
- [x] Đọc API/DTO và route hiện có cho posts.
- [x] Đọc API/DTO và route hiện có cho companions.
- [x] Chọn place activity vì có `PlaceDetailScreen` entry point và backend contract đầy đủ.
- [x] Viết test cho helper/API mapping trước khi sửa UI.
- [x] Có loading, empty, success và error state cho place activity.
- [x] Không tạo endpoint giả hoặc UI giả cho reports/posts/companions; các capability này cần entry point/product scope riêng.

**Acceptance:** frontend gọi đúng API hiện có và không lộ token/account ID/secret.

### 5. Evidence và audit update

Chỉ cập nhật từ evidence đã xác minh, không điền số liệu giả.

- [x] Xác minh postmortem SHA bằng `git rev-parse`.
- [x] Xác nhận SHA trong `docs/postmortem/2026-12-13-gemini-rpm-limit.md` là hợp lệ.
- [x] Xác nhận SHA trong `evidence/pa5/postmortem/incident-evidence.md` là hợp lệ.
- [x] Cập nhật `PA5.md` với trạng thái local đã verify.
- [x] Cập nhật `pa5-audit-report.html` không claim production verification chưa có.
- [ ] Cập nhật `docs/manual-vs-agent.md` chỉ với số liệu thật; giữ placeholder nếu chưa đo.
- [ ] Ghi rõ dashboard/SLO/alert/deployment còn pending teammate.
- [ ] Append entry trung thực vào `AI-LOG.md`.

### 6. Whole-branch verification và handoff

- [x] Chạy frontend typecheck, build và tests.
- [x] Chạy `go test ./...` non-race.
- [x] Chạy `go vet ./...` hoặc `make typecheck`.
- [x] Chạy `make fmt-check`.
- [x] Chạy `make generate-check` — pass after limiting the check to `api/internal/api/api.gen.go`; unrelated backend changes no longer cause a false positive.
- [x] Chạy `git diff --check`.
- [x] Review security/privacy diff.
- [x] Kiểm tra không stage thay đổi pre-existing.
- [x] Cập nhật task status và ledger.
- [x] Ghi handoff cần thiết vào báo cáo/checklist: local tests đã pass; workflow change và deployment verification còn cần teammate có quyền.
- [ ] Commit phần local hoàn tất với attribution bắt buộc; human sẽ commit theo repository policy.

**Không bao gồm trong local checklist:** sửa workflow deploy, merge PR, deploy Cloud Run, verify production endpoints, Monitoring dashboard/SLO/alert, IAM và tag production.

## Dependency map

```text
0 Baseline
├── 1 Manual mode (đã hoàn tất)
├── 2 Build identity local
└── 3 Telemetry
    └── 4 Frontend slices
        └── 5 Evidence/audit
            └── 6 Full verification + handoff
```

## Start point

Bắt đầu từ **3.1 Trace data flow**, sau đó làm **3.2 RED tests**. Không viết production telemetry trước khi test đã fail đúng nguyên nhân.
