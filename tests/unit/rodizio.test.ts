import { describe, expect, it } from "vitest";
import {
  easterSunday,
  findRodizioRule,
  formatCountdown,
  getRodizioStatus,
  plateFinalDigit,
  restrictedWeekday,
} from "@/features/rodizio/domain/rodizio";

const sp = findRodizioRule("São Paulo", "SP")!;
// 2026-12-14 é segunda-feira; horário de Brasília = UTC-3
const brt = (iso: string) => new Date(`${iso}-03:00`);

describe("rodízio — placa e regra", () => {
  it("lê o final da placa antiga e Mercosul", () => {
    expect(plateFinalDigit("ABC-1234")).toBe(4);
    expect(plateFinalDigit("abc1d23")).toBe(3);
    expect(plateFinalDigit("ABC12")).toBeNull();
    expect(plateFinalDigit(null)).toBeNull();
  });

  it("encontra São Paulo com ou sem acento e ignora outras cidades", () => {
    expect(findRodizioRule("sao paulo", "sp")?.id).toBe("sp-sao-paulo");
    expect(findRodizioRule("Campinas", "SP")).toBeNull();
    expect(findRodizioRule("São Paulo", "RJ")).toBeNull();
  });

  it("mapeia finais para dias da semana", () => {
    expect(restrictedWeekday(sp, 1)).toBe(1);
    expect(restrictedWeekday(sp, 4)).toBe(2);
    expect(restrictedWeekday(sp, 6)).toBe(3);
    expect(restrictedWeekday(sp, 7)).toBe(4);
    expect(restrictedWeekday(sp, 0)).toBe(5);
  });

  it("calcula a Páscoa", () => {
    expect(easterSunday(2026)).toEqual({ year: 2026, month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ year: 2027, month: 3, day: 28 });
  });
});

describe("rodízio — status", () => {
  it("em vigor na janela da manhã do dia da placa", () => {
    const s = getRodizioStatus(sp, "ABC1D21", brt("2026-12-14T08:00:00"))!;
    expect(s.activeNow).toBe(true);
    expect(s.activeWindow?.end).toBe(600);
    expect(s.next).toMatchObject({ date: "2026-12-14", minutesUntil: 9 * 60 });
  });

  it("entre as janelas, aponta a da tarde", () => {
    const s = getRodizioStatus(sp, "ABC1D21", brt("2026-12-14T11:30:00"))!;
    expect(s.activeNow).toBe(false);
    expect(s.restrictedToday).toBe(true);
    expect(s.next).toMatchObject({ date: "2026-12-14", minutesUntil: 330 });
  });

  it("depois das 20h, aponta a próxima semana", () => {
    const s = getRodizioStatus(sp, "ABC1D21", brt("2026-12-14T20:00:00"))!;
    expect(s.activeNow).toBe(false);
    expect(s.next?.date).toBe("2026-12-21");
  });

  it("outros dias: livre, com a próxima data correta", () => {
    const s = getRodizioStatus(sp, "ABC1234", brt("2026-12-10T08:00:00"))!; // final 4 = terça
    expect(s.restrictedToday).toBe(false);
    expect(s.activeNow).toBe(false);
    expect(s.next?.date).toBe("2026-12-15");
  });

  it("feriado não tem rodízio e pula para a próxima data válida", () => {
    // 25/12/2026 e 01/01/2027 são sextas e feriados
    const s = getRodizioStatus(sp, "ABC1D29", brt("2026-12-25T08:00:00"))!;
    expect(s.holidayToday).toBe(true);
    expect(s.activeNow).toBe(false);
    expect(s.next?.date).toBe("2027-01-08");
  });

  it("Corpus Christi e Sexta-feira Santa contam como feriado", () => {
    // Sexta-feira Santa 2027 = 26/03; Corpus Christi 2027 = 27/05 (quinta)
    expect(getRodizioStatus(sp, "ABC1D20", brt("2027-03-26T08:00:00"))!.holidayToday).toBe(true);
    expect(getRodizioStatus(sp, "ABC1D27", brt("2027-05-27T08:00:00"))!.holidayToday).toBe(true);
  });

  it("placa inválida não gera status", () => {
    expect(getRodizioStatus(sp, "XYZ", new Date())).toBeNull();
  });

  it("formata a contagem regressiva", () => {
    expect(formatCountdown(45)).toBe("em 45 min");
    expect(formatCountdown(135)).toBe("em 2 h 15 min");
    expect(formatCountdown(3 * 1440)).toBe("em 3 dias");
  });
});
