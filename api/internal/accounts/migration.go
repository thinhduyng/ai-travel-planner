package accounts

import _ "embed"

// Migration is the account schema, applied by the startup migration runner.
//
//go:embed 001_accounts.sql
var Migration string
