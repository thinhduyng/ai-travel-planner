package groupstore

import _ "embed"

// Migration is the groups schema.
//
//go:embed 001_groups.sql
var Migration string

// InvitationMigration is the invitation schema.
//
//go:embed 002_invitations.sql
var InvitationMigration string
