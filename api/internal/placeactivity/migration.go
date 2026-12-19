package placeactivity

import _ "embed"

// Migration creates want-to-go, check-in, and review tables.
//
//go:embed 001_place_activity.sql
var Migration string
