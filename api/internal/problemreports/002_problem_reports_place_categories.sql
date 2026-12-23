ALTER TABLE problem_reports
    ADD COLUMN IF NOT EXISTS place_id text NOT NULL DEFAULT '';

ALTER TABLE problem_reports
    DROP CONSTRAINT IF EXISTS problem_reports_category_check;

ALTER TABLE problem_reports
    ADD CONSTRAINT problem_reports_category_check
    CHECK (category IN (
        'closed', 'wrong_price', 'too_far', 'not_a_good_fit',
        'agent_error', 'invalid_schedule', 'wrong_place', 'other'
    ));
