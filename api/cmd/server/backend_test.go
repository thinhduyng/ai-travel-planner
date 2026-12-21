package main

import (
	"context"
	"testing"
)

func TestBackendRequiresCompleteConfiguration(t *testing.T) {
	for _, tc := range []struct{ dsn, origin string }{{"", "https://example.com"}, {"postgres://unused", ""}} {
		_, _, err := backend(context.Background(), tc.dsn, tc.origin, nil, nil)
		if err == nil {
			t.Fatal("partial backend configuration accepted")
		}
	}
	opts, closeDB, err := backend(context.Background(), "", "", nil, nil)
	if err != nil || opts.Auth != nil || opts.Drafts != nil {
		t.Fatalf("offline PA2 mode: %+v %v", opts, err)
	}
	closeDB()
}
