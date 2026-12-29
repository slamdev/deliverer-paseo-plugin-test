import { deleteBeta, listBetas } from "./betas.js";

for (const beta of listBetas(process.env.VERSION)) deleteBeta(beta);
