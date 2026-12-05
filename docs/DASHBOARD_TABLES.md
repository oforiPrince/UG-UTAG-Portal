# Dashboard table map

Table defaults follow the signed-in account’s effective permissions, including direct grants. Each account can choose visible columns per workspace in its browser. The record column stays visible so each row can still be identified.

The table header and record column stay in view while the grid scrolls. Quick filters combine with search and other filters. When a filter accepts multiple values, a row can match any value in that filter and must also match the other active filters. The URL records the current search, filters, sort and page. Complete collections show counts on data-driven options after search and the other active filters. Paginated collections apply filters across the collection before returning a page.

Members and executive appointments support selecting rows on the current page and exporting them to CSV with the export permission. The standard export includes all records that match the current filters.

## Built-in roles

| Role | Default table workflows |
| --- | --- |
| Member | Read documents in the member’s audience. |
| Executive | Review the member directory, appointments and organization units, read authorized documents, and review named ballots when the poll permits it. |
| Editor and Publisher | Read authorized documents. Editorial workspaces have card-based controls. |
| Secretary | Operate the member directory and import preview, manage appointments and organization units, and work with document versions and legal holds. |
| Administrator | Access the operations tables, including the activity log and advertising, and manage the directory, appointments, organization and documents. Poll privacy still applies. |

## Table controls

| Dashboard table | Audience and default columns | Filters and optional columns |
| --- | --- | --- |
| Members | Directory access shows Member, Rank and Status. Member operators with create, update or export access also see Email. Members with update or role-management access also see Roles. | Status, role, academic rank and organization unit. College, School and Department are optional. Member editors can add Staff ID. Credential operators can filter on email verification and add Email verified or Last sign-in. |
| Executive appointments | Directory access shows Executive, Position and Current. Appointment managers also see Appointed. | Current or past, term, and acting or substantive. Portfolio, Term and Acting are optional. Managers can also add Public profile. |
| Organization | Directory readers and organization managers see Unit, Type, Parent and Active. | Unit type, parent unit and availability. Parent choices and counts come from the directory. |
| Documents | Readers see Document with reference, Category, Status and Date. Document managers also see Version. | Category, status and document date range, within the account’s document audience. Sender and Recipient are optional. Managers can filter legal holds and add Legal hold or Retention class. |
| Advertising campaigns | Ad operators see Campaign with client, Status with fulfilment, Schedule and Delivery. | Campaign status, placement, house or client campaign, and payment state. Placement, End date and Payment are optional. |
| Advertising placements | Ad operators see Placement with site location, Size and Active. | Availability, site location and size. Placement key and Description are optional. |
| Advertising plans | Ad operators see Plan with placement, Price, Days and Active. | Availability, placement and duration. Last updated is optional. |
| Advertising orders | Ad operators see Client, Campaign with plan, Status with payment state, and Starts. | Order state, payment state, plan and client. Ends and Booked on are optional. |
| Advertiser clients | Ad operators see Client with contact name, Email and Active. | Availability and search. Phone, Linked member and Added are optional. |
| Activity log | Audit access shows Actor, Action with resource type, Time and Outcome. | Outcome and date range in Accra time. Request ID, Resource type and Reason are optional. |
| Executive print roster | Directory access shows Executive, Position, Portfolio and Term. | Current or past appointments and term. Portfolio can be hidden. The roster prints the selection in view. |
| Member import preview | Import access shows CSV row, Member, Staff ID, Email, Rank, Roles and Chat groups so operators can verify the file before committing. | Search the returned preview by name, email, staff ID or CSV row, and filter it by role. The import action still submits the selected file. |
| Named ballot results | Authorized organizers see Member and Choices only when the poll permits access to named ballots. | Search by member or filter by ballot choice. The printed report uses the complete authorized results. |

The member and document list APIs enforce the additional permission checks for the email-verification and legal-hold filters. Column preferences shape the table’s presentation. The API continues to enforce workspace access, document audiences and poll privacy.

News, announcements, events, galleries, carousel slides, media and the polls index use cards or lists with their own controls.
