import { SnakeNamingStrategy, toSnakeCase } from './snake-naming.strategy.js';

describe('SnakeNamingStrategy', () => {
  const strategy = new SnakeNamingStrategy();

  it('converts camelCase and PascalCase', () => {
    expect(toSnakeCase('createdOn')).toBe('created_on');
    expect(toSnakeCase('RuleAddress')).toBe('rule_address');
    expect(toSnakeCase('IPAddress')).toBe('ip_address');
  });

  it('names tables and columns, keeping explicit names', () => {
    expect(strategy.tableName('FirewallRule', undefined)).toBe('firewall_rule');
    expect(strategy.tableName('FirewallRule', 'rules')).toBe('rules');
    expect(strategy.columnName('remotePorts', undefined, [])).toBe(
      'remote_ports',
    );
    expect(strategy.columnName('remotePorts', 'ports', [])).toBe('ports');
    expect(strategy.columnName('city', undefined, ['homeAddress'])).toBe(
      'home_address_city',
    );
  });

  it('names foreign key columns', () => {
    expect(strategy.joinColumnName('rule', 'id')).toBe('rule_id');
  });
});
