import { Request, Response } from 'express';
import * as expenseService from '../services/expense.service';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPrivateFile } from '../utils/upload';
import { ListExpensesQuery } from '../validators/expense.validator';

export const listExpenses = asyncHandler(async (req: Request, res: Response) => {
  const result = await expenseService.listExpenses(
    req.query as unknown as ListExpensesQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const getExpense = asyncHandler(async (req: Request, res: Response) => {
  const expenseId = req.params.id as unknown as bigint;
  const expense = await expenseService.getExpenseById(expenseId);
  res.status(200).json({ success: true, data: { expense } });
});

export const createExpense = asyncHandler(async (req: Request, res: Response) => {
  const expense = await expenseService.createExpense({
    adminUserId: req.user!.userId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Studio expense recorded successfully.',
    data: { expense },
  });
});

export const updateExpense = asyncHandler(async (req: Request, res: Response) => {
  const expenseId = req.params.id as unknown as bigint;
  const expense = await expenseService.updateExpense({
    adminUserId: req.user!.userId,
    expenseId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Expense record updated successfully.',
    data: { expense },
  });
});

export const voidExpense = asyncHandler(async (req: Request, res: Response) => {
  const expenseId = req.params.id as unknown as bigint;
  const expense = await expenseService.voidExpense({
    adminUserId: req.user!.userId,
    expenseId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Expense voided while preserving financial history.',
    data: { expense },
  });
});

export const downloadExpenseReceipt = asyncHandler(async (req: Request, res: Response) => {
  const expenseId = req.params.id as unknown as bigint;
  const fileInfo = await expenseService.getExpenseReceiptForDownload(expenseId);
  await sendPrivateFile(res, { ...fileInfo, download: true });
});

export const deleteExpense = asyncHandler(async (req: Request, res: Response) => {
  const expenseId = req.params.id as unknown as bigint;
  const result = await expenseService.deleteExpenseByAdmin({
    adminUserId: req.user!.userId,
    expenseId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Expense record "${result.title}" deleted permanently.`,
    data: result,
  });
});
