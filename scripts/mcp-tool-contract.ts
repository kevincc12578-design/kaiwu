export const expectedMcpToolNames = [
  'kaiwu_artifact_export',
  'kaiwu_assumptions_manage',
  'kaiwu_contract_lift',
  'kaiwu_contract_patch',
  'kaiwu_project_inspect',
  'kaiwu_registry_search',
  'kaiwu_templates_list',
  'kaiwu_verify_run',
  'kaiwu_visual_review_signoff',
  'kaiwu_witness_verify',
] as const;

export type KaiwuMcpToolName = typeof expectedMcpToolNames[number];
