import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropRulePortKeywords1797662395023 implements MigrationInterface {
  name = 'DropRulePortKeywords1797662395023';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // A port keyword (RPC, Teredo, ...) stands for ports Windows picks at run
    // time for one service; no fixed number means the same: a person decides.
    const [{ count }] = (await queryRunner.query(`
            SELECT count(*)::int AS count FROM "rule"
            WHERE array_to_string("local_ports", ',') !~ '^[0-9,-]*$'
               OR array_to_string("remote_ports", ',') !~ '^[0-9,-]*$'
        `)) as [{ count: number }];
    if (count > 0) {
      throw new Error(
        `${count} rule(s) use a port keyword (RPC, Teredo, ...). Replace it with port numbers (or delete the rules) before running this migration.`,
      );
    }
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD CONSTRAINT "CHK_rule_local_ports" CHECK (array_to_string("local_ports", ',') ~ '^[0-9,-]*$')
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD CONSTRAINT "CHK_rule_remote_ports" CHECK (array_to_string("remote_ports", ',') ~ '^[0-9,-]*$')
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "rule" DROP CONSTRAINT "CHK_rule_remote_ports"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule" DROP CONSTRAINT "CHK_rule_local_ports"
        `);
  }
}
