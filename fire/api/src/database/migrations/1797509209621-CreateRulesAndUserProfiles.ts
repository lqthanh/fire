import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRulesAndUserProfiles1797509209621 implements MigrationInterface {
  name = 'CreateRulesAndUserProfiles1797509209621';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "user_profile" (
                "id" character varying(255) NOT NULL,
                "username" character varying(255) NOT NULL,
                "display_name" character varying(255),
                "email" character varying(320),
                "last_seen_on" TIMESTAMP WITH TIME ZONE NOT NULL,
                "created_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_f44d0cd18cfd80b0fed7806c3b7" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "rule" (
                "created_by" character varying(255),
                "created_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_by" character varying(255),
                "updated_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "version" integer NOT NULL DEFAULT '1',
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "display_name" character varying(255) NOT NULL,
                "description" text,
                "enabled" boolean NOT NULL DEFAULT true,
                "direction" character varying(16) NOT NULL,
                "action" character varying(16) NOT NULL,
                "program" character varying(1024),
                "service" character varying(256),
                "protocol" character varying(16) NOT NULL DEFAULT 'any',
                "local_ports" text array NOT NULL DEFAULT '{}',
                "remote_ports" text array NOT NULL DEFAULT '{}',
                "icmp_types" text array NOT NULL DEFAULT '{}',
                "local_address_mode" character varying(16) NOT NULL DEFAULT 'any',
                "remote_address_mode" character varying(16) NOT NULL DEFAULT 'any',
                "profiles" text array NOT NULL DEFAULT '{}',
                "interface_types" text array NOT NULL DEFAULT '{}',
                "edge_traversal" character varying(16) NOT NULL DEFAULT 'block',
                CONSTRAINT "UQ_d629cbcb7725fc8c547412e0525" UNIQUE ("display_name"),
                CONSTRAINT "CHK_rule_edge_traversal" CHECK (
                    "edge_traversal" IN ('block', 'allow', 'defer-user', 'defer-app')
                ),
                CONSTRAINT "CHK_rule_remote_address_mode" CHECK ("remote_address_mode" IN ('any', 'specific')),
                CONSTRAINT "CHK_rule_local_address_mode" CHECK ("local_address_mode" IN ('any', 'specific')),
                CONSTRAINT "CHK_rule_action" CHECK ("action" IN ('allow', 'block')),
                CONSTRAINT "CHK_rule_direction" CHECK ("direction" IN ('inbound', 'outbound')),
                CONSTRAINT "PK_a5577f464213af7ffbe866e3cb5" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "rule_address" (
                "created_by" character varying(255),
                "created_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_by" character varying(255),
                "updated_on" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "version" integer NOT NULL DEFAULT '1',
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "rule_id" uuid NOT NULL,
                "side" character varying(16) NOT NULL,
                "address" character varying(100) NOT NULL,
                CONSTRAINT "UQ_rule_address_rule_side_address" UNIQUE ("rule_id", "side", "address"),
                CONSTRAINT "CHK_rule_address_side" CHECK ("side" IN ('local', 'remote')),
                CONSTRAINT "PK_afe7d9a664d60158f8442bdff3d" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "rule_address"
            ADD CONSTRAINT "FK_f769b4e127b94fb712fd9b8a2fb" FOREIGN KEY ("rule_id") REFERENCES "rule"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "rule_address" DROP CONSTRAINT "FK_f769b4e127b94fb712fd9b8a2fb"
        `);
    await queryRunner.query(`
            DROP TABLE "rule_address"
        `);
    await queryRunner.query(`
            DROP TABLE "rule"
        `);
    await queryRunner.query(`
            DROP TABLE "user_profile"
        `);
  }
}
