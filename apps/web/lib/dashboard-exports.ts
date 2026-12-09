type CsvFieldGroup = {
  label: string;
  fields: readonly { key: string; label: string }[];
};

export type DashboardCsvConfig = {
  title: string;
  endpoint: string;
  filename: string;
  groups: readonly CsvFieldGroup[];
};

export const memberCsvExport: DashboardCsvConfig = {
  title: "Export members",
  endpoint: "/api/v1/members/exports/csv",
  filename: "ug-utag-members.csv",
  groups: [
    {
      label: "Member fields",
      fields: [
        { key: "staff_id", label: "Staff ID" },
        { key: "title", label: "Title" },
        { key: "other_name", label: "Other names" },
        { key: "surname", label: "Surname" },
        { key: "email", label: "Email" },
        { key: "phone_number", label: "Phone number" },
        { key: "academic_rank", label: "Academic rank" },
        { key: "status", label: "Status" },
        { key: "roles", label: "Roles" },
      ],
    },
  ],
};

export const executiveCsvExport: DashboardCsvConfig = {
  title: "Export executive appointments",
  endpoint: "/api/v1/executives/exports/csv",
  filename: "ug-utag-executives.csv",
  groups: [
    {
      label: "Appointment fields",
      fields: [
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "position", label: "Position" },
        { key: "portfolio", label: "Portfolio" },
        { key: "appointed_on", label: "Appointment date" },
        { key: "ended_on", label: "End date" },
        { key: "term_number", label: "Term number" },
        { key: "acting", label: "Acting appointment" },
        { key: "current", label: "Current appointment" },
        { key: "public", label: "Public profile" },
        { key: "show_email", label: "Email visibility" },
        { key: "show_phone", label: "Phone visibility" },
      ],
    },
  ],
};

const pollGroups: readonly CsvFieldGroup[] = [
  {
    label: "Summary",
    fields: [
      { key: "title", label: "Poll title" },
      { key: "question", label: "Question" },
      { key: "generated_at", label: "Report generated at" },
      { key: "eligible_count", label: "Eligible members" },
      { key: "response_count", label: "Response count" },
      { key: "turnout_percent", label: "Turnout percentage" },
    ],
  },
  {
    label: "Option results",
    fields: [
      { key: "option", label: "Option" },
      { key: "votes", label: "Votes" },
      { key: "percent", label: "Percent of respondents" },
    ],
  },
];

const namedBallotGroup: CsvFieldGroup = {
  label: "Named ballots",
  fields: [
    { key: "member_name", label: "Voter name" },
    { key: "selected_options", label: "Selected options" },
  ],
};

export function pollCsvExport(
  pollId: string,
  includeNamedBallots: boolean,
): DashboardCsvConfig {
  return {
    title: "Export poll results",
    endpoint: `/api/v1/polls/${pollId}/export`,
    filename: `utag-poll-${pollId}.csv`,
    groups: includeNamedBallots
      ? [...pollGroups, namedBallotGroup]
      : pollGroups,
  };
}
