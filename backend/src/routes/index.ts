import { Router } from "express";
import { openApiSpec } from "../lib/openapi";
import aiRoutes from "./ai.routes";
import authRoutes from "./auth.routes";
import customersRoutes from "./customers.routes";
import dashboardRoutes from "./dashboard.routes";
import healthRoutes from "./health.routes";
import ordersRoutes from "./orders.routes";
import productsRoutes from "./products.routes";
import queueRoutes from "./queue.routes";
import portfolioRoutes from "./portfolio.routes";

const router = Router();

router.get("/docs", (_req, res) => {
  res.json(openApiSpec);
});

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/customers", customersRoutes);
router.use("/products", productsRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/queue", queueRoutes);
router.use("/orders", ordersRoutes);
router.use("/ai", aiRoutes);
router.use("/portfolio", portfolioRoutes);

export default router;
