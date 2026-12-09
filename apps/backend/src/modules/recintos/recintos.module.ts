import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecintoEntity } from './entities/recinto.entity';
import { SubEventoEntity } from '../eventos/entities/subevento.entity';
import { RecintoService } from './services/recinto.service';
import { EspaciosController } from './controllers/espacios.controller';
import { EstadoEquipoEntity } from './entities/estadoEquipo.entity';
import { ReservationsModule } from '../reservas/reservations.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([RecintoEntity, SubEventoEntity, EstadoEquipoEntity]),
    ReservationsModule,
  ],
  controllers: [EspaciosController],
  providers: [RecintoService],
  exports: [RecintoService],
})
export class RecintosModule {}
