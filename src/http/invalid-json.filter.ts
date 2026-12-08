import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter } from '@nestjs/common';

interface JsonResponse {
  status(code: number): { json(body: unknown): unknown };
}

export const INVALID_JSON_MESSAGE = 'O corpo da requisição não é um JSON válido.';

// O erro do JSON.parse traz um trecho do corpo, que pode conter a senha: troca por mensagem fixa (R9).
@Catch(BadRequestException)
export class InvalidJsonFilter implements ExceptionFilter {
  catch(exception: BadRequestException, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<JsonResponse>();
    const body =
      exception.cause instanceof SyntaxError
        ? { statusCode: 400, message: INVALID_JSON_MESSAGE, error: 'Bad Request' }
        : exception.getResponse();
    response.status(exception.getStatus()).json(body);
  }
}
