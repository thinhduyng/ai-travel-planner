# One command per check. CI runs exactly these targets (.github/workflows/ci.yml).
SHELL := /bin/bash
API   := api
BIN   := $(CURDIR)/bin
GOLANGCI_LINT_VERSION := v2.15.0

.PHONY: tools lint fmt fmt-check typecheck generate generate-check test contract check run eval eval-dev eval-own eval-set eval-ci

tools: $(BIN)/golangci-lint
$(BIN)/golangci-lint:
	GOBIN=$(BIN) go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION)

## Lint
lint: tools
	cd $(API) && $(BIN)/golangci-lint run ./...

## Format (writes files)
fmt:
	cd $(API) && gofmt -w .

## Format check
fmt-check:
	@cd $(API) && files="$$(gofmt -l .)" && if [ -n "$$files" ]; then echo "Not gofmt'd:"; echo "$$files"; exit 1; fi

## Type check (compile + vet)
typecheck:
	cd $(API) && go vet ./...

## Regenerate code from the OpenAPI spec
generate:
	cd $(API) && go generate ./...

## Fail if generated code is stale (regenerates, then checks only generated output)
generate-check:
	@before=$$(mktemp); cp $(API)/internal/api/api.gen.go $$before; \
	(cd $(API) && go generate ./...); \
	if ! cmp -s $$before $(API)/internal/api/api.gen.go; then \
		echo "Generated code is out of date: run 'make generate' and commit"; \
		rm -f $$before; exit 1; \
	fi; \
	rm -f $$before

## Unit tests
test:
	cd $(API) && go test -race $$(go list ./... | grep -v /contract)

## Contract tests (over real HTTP)
contract:
	cd $(API) && go test -race -count=1 -v ./contract/...

## Everything CI runs (generate-check needs a clean git tree, so it runs in CI only)
check: lint fmt-check typecheck test contract

run:
	cd $(API) && go run ./cmd/server

## Eval gate (PA#4): run the real agent, then the published eval.mjs, on the dev set and on our
## own requests. Needs LLM_API_KEY. Plans and tool logs are written fresh under $(EVAL_OUT) by
## this run, never read from the repository. A non-zero exit of the agent or eval.mjs fails it.
EVAL_DATA      := data/atp-data-export
EVAL_OUT       ?= runs/ci
EVAL_DELAY     ?= 0s
EVAL_SET_DELAY ?= 0

eval: eval-dev
	@if [ "$(EVAL_SET_DELAY)" -gt 0 ] 2>/dev/null; then \
		echo "cooling down $(EVAL_SET_DELAY)s before own eval set..."; \
		sleep "$(EVAL_SET_DELAY)"; \
	fi
	$(MAKE) eval-own

## CI entry point. When EVAL_BASE is a valid commit (pull requests and non-tag pushes to main),
## the full eval runs only if something the agent depends on changed; web-only or docs-only
## changes are skipped. With no EVAL_BASE (tags such as pa4/pa5, workflow_dispatch) the full
## eval always runs.
EVAL_PATHS := \
	api/go.mod api/go.sum \
	api/cmd/agent-eval \
	api/internal/accounts \
	api/internal/agenthttp \
	api/internal/agentrunner \
	api/internal/authhttp \
	api/internal/drafts \
	api/internal/groups \
	api/internal/holidays \
	api/internal/places \
	api/internal/planvalidation \
	api/internal/profiles \
	api/internal/sessions \
	api/internal/spending \
	api/internal/telemetry \
	api/internal/weather \
	data evals Makefile .github/workflows/ci.yml
EVAL_BASE  ?=

eval-ci:
	@if [ -n "$(EVAL_BASE)" ] && git rev-parse --verify "$(EVAL_BASE)^{commit}" >/dev/null 2>&1 \
		&& git diff --quiet "$(EVAL_BASE)" HEAD -- $(EVAL_PATHS); then \
		echo "eval skipped: no change under EVAL_PATHS since $(EVAL_BASE)"; \
	else \
		$(MAKE) eval; \
	fi

eval-dev:
	$(MAKE) eval-set SET=dev REQUESTS=data/travel-eval/dev-set/requests.jsonl

eval-own:
	$(MAKE) eval-set SET=own REQUESTS=evals/own/requests.jsonl

eval-set:
	cd $(API) && go run ./cmd/agent-eval --data ../$(EVAL_DATA) --requests ../$(REQUESTS) \
		--plans ../$(EVAL_OUT)/$(SET)/plans.jsonl --tools ../$(EVAL_OUT)/$(SET)/tool-log.jsonl --delay $(EVAL_DELAY)
	node data/travel-eval/eval.mjs --data $(EVAL_DATA) --requests $(REQUESTS) \
		--plans $(EVAL_OUT)/$(SET)/plans.jsonl --tools $(EVAL_OUT)/$(SET)/tool-log.jsonl \
		--json $(EVAL_OUT)/$(SET)/report.json > $(EVAL_OUT)/$(SET)/report.txt; \
		status=$$?; cat $(EVAL_OUT)/$(SET)/report.txt; exit $$status
