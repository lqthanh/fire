import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropRuleProgramAndService1797587593484 implements MigrationInterface {
  name = 'DropRuleProgramAndService1797587593484';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Dropping a program or service would widen an Allow rule to every
    // program: stop and let a person review such rules first.
    const [{ count }] = (await queryRunner.query(`
            SELECT count(*)::int AS count FROM "rule"
            WHERE "program" IS NOT NULL OR "service" IS NOT NULL
        `)) as [{ count: number }];
    if (count > 0) {
      throw new Error(
        `${count} rule(s) still have a program or service. Review them (clear the columns or delete the rules) before running this migration.`,
      );
    }
    await queryRunner.query(`
            ALTER TABLE "rule" DROP COLUMN "program"
        `);
    await queryRunner.query(`
            ALTER TABLE "rule" DROP COLUMN "service"
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD "service" character varying(256)
        `);
    await queryRunner.query(`
            ALTER TABLE "rule"
            ADD "program" character varying(1024)
        `);
  }
}
