package companions

import _ "embed"

// Migration creates opt-in companion preferences.
//
//go:embed 001_companions.sql
var Migration string
