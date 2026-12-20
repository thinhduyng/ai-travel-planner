package problemreports

import _ "embed"

// Migration creates the problem report table.
//
//go:embed 001_problem_reports.sql
var Migration string

// PlaceCategoriesMigration adds place_id and aligns report categories.
//
//go:embed 002_problem_reports_place_categories.sql
var PlaceCategoriesMigration string
