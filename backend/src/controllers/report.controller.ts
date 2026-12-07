import { Request, Response } from 'express';
import * as reportService from '../services/report.service';
import { asyncHandler } from '../utils/asyncHandler';
import { CsvExportQuery, ReportFilterQuery } from '../validators/report.validator';

export const getOverview = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getOverviewReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getFinancial = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getFinancialReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getBookings = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getBookingsReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getExpenses = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getExpensesReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getPhotographers = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getPhotographersReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getCustomers = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getCustomersReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getDeliveries = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getDeliveriesReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getServicesPopularity = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getServicesPopularityReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const getCustomerHistory = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.getCustomerHistoryReport(
    req.query as unknown as ReportFilterQuery
  );
  res.status(200).json({ success: true, data: report });
});

export const exportCsv = asyncHandler(async (req: Request, res: Response) => {
  const { filename, csv } = await reportService.exportReportCsv(
    req.query as unknown as CsvExportQuery
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(csv);
});

export const exportPdf = asyncHandler(async (req: Request, res: Response) => {
  const { filename, buffer } = await reportService.exportReportPdf(
    req.query as unknown as ReportFilterQuery
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(buffer);
});
