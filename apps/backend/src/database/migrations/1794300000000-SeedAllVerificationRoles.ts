import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedAllVerificationRoles1794300000000
  implements MigrationInterface
{
  name = 'SeedAllVerificationRoles1794300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO rol ("idRol", rol) OVERRIDING SYSTEM VALUE
      VALUES (1, 1), (2, 2), (3, 3), (4, 4), (5, 5)
      ON CONFLICT ("idRol") DO NOTHING;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Keep roles to avoid violating existing verificacion foreign keys
  }
}
