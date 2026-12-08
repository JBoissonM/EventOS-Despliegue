import {
  ExecutionContext,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModule,
} from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dbOptions } from './database/data-source';
import { StorageModule } from './common/storage/storage.module';
import { AuthModule } from './modules/auth/auth.module';
import { EventosModule } from './modules/eventos/eventos.module';
import { RecintosModule } from './modules/recintos/recintos.module';
import { ReservationsModule } from './modules/reservas/reservations.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { LogisticaModule } from './modules/logistica/logistica.module';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.ip || req.socket?.remoteAddress || 'unknown-ip';

    const idUsuario = req.user?.sub ?? req.user?.idUsuario;
    if (idUsuario) {
      return `usr-${idUsuario}-${ip}`;
    }

    const authHeader = req.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return `tkn-${authHeader.slice(-16)}-${ip}`;
    }

    return `ip-${ip}`;
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
  ): Promise<void> {
    throw new ThrottlerException(
      'Has excedido el límite de intentos permitidos. Por favor, espera un minuto antes de volver a intentarlo.',
    );
  }
}

@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 500,
      },
    ]),
    TypeOrmModule.forRoot({
      ...dbOptions,
      autoLoadEntities: true,
      synchronize: false,
    }),
    StorageModule,
    AuthModule,
    EventosModule,
    RecintosModule,
    ReservationsModule,
    UsuariosModule,
    LogisticaModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
  ],
})
export class AppModule implements OnModuleInit {
  private readonly logger = new Logger(AppModule.name);

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.dataSource.query(
        `ALTER TABLE usuario ADD COLUMN IF NOT EXISTS "jtiSesionActiva" varchar(100);`,
      );
      await this.dataSource.query(
        `ALTER TABLE usuario ADD COLUMN IF NOT EXISTS "motivoRechazoVerificacion" text;`,
      );
      await this.dataSource.query(
        `CREATE TABLE IF NOT EXISTS "tokenRevocado" (
          jti varchar(100) PRIMARY KEY,
          "expiraEn" timestamp NOT NULL
        );`,
      );
      await this.dataSource.query(
        `CREATE INDEX IF NOT EXISTS "IDX_tokenRevocado_expiraEn"
         ON "tokenRevocado" ("expiraEn");`,
      );
      await this.dataSource.query(
        `ALTER TABLE evento ADD COLUMN IF NOT EXISTS "fechaAprobacion" timestamp;`,
      );
    } catch (error) {
      this.logger.error('Error al asegurar columnas/tablas de sesión y eventos', error);
    }
  }
}