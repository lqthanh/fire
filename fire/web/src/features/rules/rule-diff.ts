import type { Rule, RuleCreate, RuleUpdate } from '../../api/generated';

/**
 * The fields of `next` that differ from `current`: a PATCH sends only what
 * the user changed, so it doesn't overwrite other fields edited meanwhile.
 */
export function changedFields(
  current: Rule,
  next: Required<RuleCreate>,
): RuleUpdate {
  const changes: Record<string, unknown> = {};
  const before: Record<string, unknown> = current;
  for (const [key, value] of Object.entries(next)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(value))
      changes[key] = value;
  }
  return changes;
}

export function toRuleValues(rule: Rule): Required<RuleCreate> {
  return {
    displayName: rule.displayName,
    description: rule.description,
    enabled: rule.enabled,
    direction: rule.direction,
    action: rule.action,
    program: rule.program,
    service: rule.service,
    protocol: rule.protocol,
    localPorts: rule.localPorts,
    remotePorts: rule.remotePorts,
    icmpTypes: rule.icmpTypes,
    localAddressMode: rule.localAddressMode,
    remoteAddressMode: rule.remoteAddressMode,
    profiles: rule.profiles,
    interfaceTypes: rule.interfaceTypes,
    edgeTraversal: rule.edgeTraversal,
  };
}
