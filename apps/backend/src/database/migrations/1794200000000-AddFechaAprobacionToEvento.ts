import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFechaAprobacionToEvento1794200000000
  implements MigrationInterface
{
  name = 'AddFechaAprobacionToEvento1794200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evento" ADD COLUMN IF NOT EXISTS "fechaAprobacion" timestamp;`,
    );

    await queryRunner.query(
      `UPDATE "evento" e
       SET "fechaAprobacion" = b."primeraAprobacion"
       FROM (
         SELECT "idEvento", MIN("fechaHoraCambio") AS "primeraAprobacion"
         FROM "bitacoraEvento"
         WHERE "idEstadoEvento" = 2
         GROUP BY "idEvento"
       ) b
       WHERE e."idEvento" = b."idEvento"
         AND e."fechaAprobacion" IS NULL;`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evento" DROP COLUMN IF EXISTS "fechaAprobacion";`,
    );
  }
}
