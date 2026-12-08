import { Injectable } from '@nestjs/common';

// Fonte de tempo em ms: os testes trocam este provider para avançar a janela sem esperar (R2, R3).
@Injectable()
export class Clock {
  now(): number {
    return Date.now();
  }
}
