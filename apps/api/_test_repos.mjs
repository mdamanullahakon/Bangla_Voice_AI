import { listSchemas } from "./src/repositories/structuredOutputRepo.js";
import { listCampaigns } from "./src/repositories/campaignRepo.js";
import { listIntegrations } from "./src/repositories/crmRepo.js";

const tenantId = "default-tenant-0000";

try { const r = await listSchemas(tenantId); console.log("schemas ok:", r.length); }
catch(e) { console.error("schemas ERROR:", e.message); }

try { const r = await listCampaigns(tenantId); console.log("campaigns ok:", r.length); }
catch(e) { console.error("campaigns ERROR:", e.message); }

try { const r = await listIntegrations(tenantId); console.log("crm ok:", r.length); }
catch(e) { console.error("crm ERROR:", e.message); }
