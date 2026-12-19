import { MigrationInterface, QueryRunner } from 'typeorm';

export class TightenTextAndAddressChecks1797665727113 implements MigrationInterface {
  name = 'TightenTextAndAddressChecks1797665727113';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Rewriting names, descriptions or addresses silently could change what a
    // rule means or how it is found: a person fixes these rows first.
    const [{ rules }] = (await queryRunner.query(`
            SELECT count(*)::int AS rules FROM "rule"
            WHERE "display_name" ~ '[\\x01-\\x1f\\x7f]'
               OR "description" ~ '[\\x01-\\x08\\x0b-\\x1f\\x7f]'
        `)) as [{ rules: number }];
    const [{ addresses }] = (await queryRunner.query(`
            SELECT count(*)::int AS addresses FROM "rule_address"
            WHERE "address" !~ '^[0-9A-Za-z.:/-]+$'
               OR ("side" = 'local' AND "address" ~ '^[A-Za-z]+$')
        `)) as [{ addresses: number }];
    if (rules > 0 || addresses > 0) {
      throw new Error(
        `${rules} rule(s) have control characters in the name or description, and ${addresses} address(es) are malformed or use a keyword on the local side. Fix or delete them before running this migration.`,
      );
    }
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD CONSTRAINT "CHK_rule_display_name" CHECK ("display_name" !~ '[\\x01-\\x1f\\x7f]')
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD CONSTRAINT "CHK_rule_description" CHECK ("description" !~ '[\\x01-\\x08\\x0b-\\x1f\\x7f]')
        `);
    await queryRunner.query(`
            ALTER TABLE "rule_address"
            ADD CONSTRAINT "CHK_rule_address_chars" CHECK ("address" ~ '^[0-9A-Za-z.:/-]+$')
        `);
    await queryRunner.query(`
            ALTER TABLE "rule_address"
            ADD CONSTRAINT "CHK_rule_address_local_keyword" CHECK ("side" <> 'local' OR "address" !~ '^[A-Za-z]+$')
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "rule_address" DROP CONSTRAINT "CHK_rule_address_local_keyword"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule_address" DROP CONSTRAINT "CHK_rule_address_chars"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule" DROP CONSTRAINT "CHK_rule_description"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule" DROP CONSTRAINT "CHK_rule_display_name"
        `);
  }
}
