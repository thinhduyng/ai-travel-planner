package companions

import _ "embed"

// Migration creates opt-in companion preferences.
//
//go:embed 001_companions.sql
var Migration string

// SafetyMigration creates companion block and report tables.
//
//go:embed 002_companion_safety.sql
var SafetyMigration string
