import { By, WebDriver, until } from "selenium-webdriver";
import { BASE_URL } from "../utils/testEnv";

export type TipoPerfilVerificacion =
  | "Estudiante"
  | "Profesor"
  | "Empresa"
  | "Externo";

export class AccountVerificationPage {
  constructor(private readonly driver: WebDriver) {}

  async openProfile(): Promise<void> {
    await this.driver.get(`${BASE_URL}/perfil`);
    await this.driver.wait(
      until.elementLocated(By.xpath("//h1[normalize-space()='Perfil']")),
      8000,
    );
  }

  async openVerificationForm(): Promise<void> {
    await this.driver.get(`${BASE_URL}/verificacion`);
    await this.driver.wait(
      until.elementLocated(
        By.xpath("//h1[normalize-space()='Verificación de identidad']"),
      ),
      8000,
    );
  }

  async clickVerifyAccountFromProfile(): Promise<void> {
    const btn = await this.driver.wait(
      until.elementLocated(
        By.xpath("//button[normalize-space()='Verificar Cuenta']"),
      ),
      8000,
    );
    await btn.click();
    await this.driver.wait(until.urlContains("/verificacion"), 8000);
  }

  async isBadgeVisible(
    label: "Sin verificar" | "En revisión" | "Verificado",
    timeoutMs = 8000,
  ): Promise<boolean> {
    try {
      const badge = await this.driver.wait(
        until.elementLocated(
          By.xpath(`//span[normalize-space()='${label}']`),
        ),
        timeoutMs,
      );
      return await badge.isDisplayed();
    } catch {
      return false;
    }
  }

  async isTextVisible(text: string, timeoutMs = 6000): Promise<boolean> {
    try {
      const el = await this.driver.wait(
        until.elementLocated(
          By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(text)})]`),
        ),
        timeoutMs,
      );
      return await el.isDisplayed();
    } catch {
      return false;
    }
  }

  async selectProfileType(tipo: TipoPerfilVerificacion): Promise<void> {
    const selectPerfil = await this.driver.wait(
      until.elementLocated(By.id("tipoPerfil")),
      5000,
    );
    await selectPerfil.findElement(By.css(`option[value='${tipo}']`)).click();
  }

  async fillAdditionalInfo(value: string): Promise<void> {
    const input = await this.driver.wait(
      until.elementLocated(By.id("infoAdicional")),
      5000,
    );
    await input.clear();
    if (value) {
      await input.sendKeys(value);
    }
  }

  async attachPdf(pdfAbsolutePath: string): Promise<void> {
    const fileInput = await this.driver.wait(
      until.elementLocated(By.id("archivo")),
      5000,
    );
    await fileInput.sendKeys(pdfAbsolutePath);
  }

  async submitVerificationRequest(): Promise<void> {
    const btn = await this.driver.wait(
      until.elementLocated(
        By.xpath("//button[normalize-space()='Enviar solicitud de verificacion']"),
      ),
      5000,
    );
    await btn.click();
  }

  // =========================================================================
  // Subdirección: /subdireccion/verificaciones & /subdireccion/verificaciones/:id
  // =========================================================================

  async openSubdireccionVerificationsList(): Promise<void> {
    await this.driver.get(`${BASE_URL}/subdireccion/verificaciones`);
    await this.driver.wait(
      until.elementLocated(
        By.xpath("//h1[normalize-space()='Solicitudes de verificación']"),
      ),
      8000,
    );
    // Wait until loading spinner disappears
    await this.driver.wait(async () => {
      const spinners = await this.driver.findElements(
        By.xpath("//*[contains(normalize-space(), 'Cargando solicitudes de verificación')]"),
      );
      return spinners.length === 0;
    }, 10000);
  }

  async searchInVerificationsList(term: string): Promise<void> {
    const searchInput = await this.driver.wait(
      until.elementLocated(
        By.css("input[placeholder*='Buscar por rol o solicitante']"),
      ),
      5000,
    );
    await searchInput.clear();
    if (term) {
      await searchInput.sendKeys(term);
    }
  }

  async clickVerSolicitudFor(applicantNameOrText: string): Promise<void> {
    const rowBtn = await this.driver.wait(
      until.elementLocated(
        By.xpath(
          `//tr[contains(normalize-space(), ${JSON.stringify(applicantNameOrText)})]//button[normalize-space()='Ver solicitud']`,
        ),
      ),
      8000,
    );
    await rowBtn.click();
    await this.driver.wait(
      until.urlMatches(/\/subdireccion\/verificaciones\/\d+/),
      8000,
    );
    await this.driver.wait(
      until.elementLocated(
        By.xpath("//h1[normalize-space()='Verificación de usuario']"),
      ),
      8000,
    );
  }

  async openRejectModal(): Promise<void> {
    const rejectBtn = await this.driver.wait(
      until.elementLocated(By.xpath("//button[normalize-space()='Rechazar']")),
      5000,
    );
    await rejectBtn.click();
    await this.driver.wait(
      until.elementLocated(
        By.xpath(
          "//dialog[@open]//*[contains(normalize-space(), 'Rechazar verificación de usuario')]",
        ),
      ),
      5000,
    );
  }

  async selectRejectionReason(reasonValue: string): Promise<void> {
    const select = await this.driver.wait(
      until.elementLocated(By.css("dialog[open] #motivoRechazo")),
      5000,
    );
    await select.findElement(By.css(`option[value='${reasonValue}']`)).click();
  }

  async fillRejectionDetail(detail: string): Promise<void> {
    const textarea = await this.driver.wait(
      until.elementLocated(By.css("dialog[open] #detalleRechazo")),
      5000,
    );
    await textarea.clear();
    if (detail) {
      await textarea.sendKeys(detail);
    }
  }

  async submitRejectModal(): Promise<void> {
    const btn = await this.driver.wait(
      until.elementLocated(
        By.xpath("//dialog[@open]//button[normalize-space()='Confirmar rechazo']"),
      ),
      5000,
    );
    await btn.click();
  }

  async approveFromDetail(): Promise<void> {
    const openModalBtn = await this.driver.wait(
      until.elementLocated(
        By.xpath("//button[normalize-space()='Verificar usuario']"),
      ),
      5000,
    );
    await openModalBtn.click();

    await this.driver.wait(
      until.elementLocated(
        By.xpath(
          "//dialog[@open]//*[contains(normalize-space(), 'Confirmar verificación')]",
        ),
      ),
      5000,
    );

    const confirmBtn = await this.driver.wait(
      until.elementLocated(
        By.xpath("//dialog[@open]//button[normalize-space()='Aprobar usuario']"),
      ),
      5000,
    );
    await confirmBtn.click();
  }
}
