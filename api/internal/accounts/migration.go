package accounts

import _ "embed"

// Migration is the account schema, applied by the startup migration runner.
//
//go:embed 001_accounts.sql
var Migration string

// RolesMigration adds the account role boundary without changing the original migration.
//
//go:embed 005_account_roles.sql
var RolesMigration string
