import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPersistentSessionAndRevokedTokens1794200000000
  implements MigrationInterface
{
  name = 'AddPersistentSessionAndRevokedTokens1794200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE usuario ADD COLUMN IF NOT EXISTS "jtiSesionActiva" varchar(100);`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "tokenRevocado" (
        jti varchar(100) PRIMARY KEY,
        "expiraEn" timestamp NOT NULL
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "tokenRevocado";`);
    await queryRunner.query(
      `ALTER TABLE usuario DROP COLUMN IF EXISTS "jtiSesionActiva";`,
    );
  }
}
