export const AgentRole = Object.freeze({
  COO: 'COO',
  PM: 'PM',
  FE: 'FE',
  BE: 'BE',
  QA: 'QA',
  REVIEWER: 'Reviewer'
});

const { COO, PM, FE, BE, QA, REVIEWER } = AgentRole;

// Keep the existing API representation (role, title, department).
export const agents = [
  [COO, 'Điều phối', 'Executive'],
  [PM, 'Lập kế hoạch và hợp đồng tích hợp', 'Product'],
  [FE, 'Giao diện và trải nghiệm', 'Engineering'],
  [BE, 'API, dữ liệu và nghiệp vụ', 'Engineering'],
  [QA, 'Kiểm thử tích hợp', 'Quality'],
  [REVIEWER, 'Đánh giá độc lập', 'Quality']
];

export function isImplementationRole(role) {
  return [FE, BE].includes(role);
}

export function isReviewRole(role) {
  return [QA, REVIEWER].includes(role);
}

export function isReadOnlyRole(role) {
  return role === PM || isReviewRole(role);
}
