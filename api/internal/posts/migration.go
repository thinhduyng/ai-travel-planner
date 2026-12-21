package posts

import _ "embed"

// Migration creates moderated moment and promotion posts.
//
//go:embed 001_posts.sql
var Migration string

// InteractionsMigration creates post likes and comments.
//
//go:embed 002_post_interactions.sql
var InteractionsMigration string
