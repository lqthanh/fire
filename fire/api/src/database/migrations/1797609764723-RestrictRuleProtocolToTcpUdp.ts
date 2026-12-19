import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestrictRuleProtocolToTcpUdp1797609764723 implements MigrationInterface {
  name = 'RestrictRuleProtocolToTcpUdp1797609764723';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // A rule for another protocol (any, ICMP, GRE, ...) cannot be turned into
    // TCP or UDP without changing what it lets through: a person decides.
    const [{ count }] = (await queryRunner.query(`
            SELECT count(*)::int AS count FROM "rule"
            WHERE "protocol" NOT IN ('tcp', 'udp') OR cardinality("icmp_types") > 0
        `)) as [{ count: number }];
    if (count > 0) {
      throw new Error(
        `${count} rule(s) use a protocol other than tcp or udp, or ICMP types. Change them to tcp or udp (or delete them) before running this migration.`,
      );
    }
    await queryRunner.query(`
            ALTER TABLE "rule" DROP COLUMN "icmp_types"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ALTER COLUMN "protocol" DROP DEFAULT
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD CONSTRAINT "CHK_rule_protocol" CHECK ("protocol" IN ('tcp', 'udp'))
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "rule" DROP CONSTRAINT "CHK_rule_protocol"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ALTER COLUMN "protocol"
            SET DEFAULT 'any'
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD "icmp_types" text array NOT NULL DEFAULT '{}'
        `);
  }
}
