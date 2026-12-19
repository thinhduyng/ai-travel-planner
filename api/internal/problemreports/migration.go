package problemreports

import _ "embed"

// Migration creates the problem report table.
//
//go:embed 001_problem_reports.sql
var Migration string
