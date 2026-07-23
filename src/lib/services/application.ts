import { db } from "@/lib/db";
import type { ApplicationStatus } from "@prisma/client";

export interface CreateApplicationInput {
  jobId: string;
  status?: ApplicationStatus;
  notes?: string;
  appliedDate?: Date;
}

export interface UpdateApplicationInput {
  status?: ApplicationStatus;
  notes?: string;
  appliedDate?: Date;
  followUpDate?: Date | null;
}

export interface ApplicationFilter {
  status?: ApplicationStatus;
  jobId?: string;
  dateFrom?: Date;
  dateTo?: Date;
}

export class ApplicationService {
  async create(input: CreateApplicationInput) {
    return db.application.create({
      data: {
        jobId: input.jobId,
        status: input.status || "SAVED",
        notes: input.notes,
        appliedDate: input.appliedDate,
      },
    });
  }

  async update(id: string, input: UpdateApplicationInput) {
    return db.application.update({
      where: { id },
      data: {
        ...(input.status !== undefined && { status: input.status }),
        ...(input.notes !== undefined && { notes: input.notes }),
        ...(input.appliedDate !== undefined && { appliedDate: input.appliedDate }),
        ...(input.followUpDate !== undefined && { followUpDate: input.followUpDate }),
      },
    });
  }

  async delete(id: string) {
    return db.application.delete({ where: { id } });
  }

  async getAll(filter?: ApplicationFilter) {
    const where: any = {};

    if (filter?.status) where.status = filter.status;
    if (filter?.jobId) where.jobId = filter.jobId;
    if (filter?.dateFrom || filter?.dateTo) {
      where.createdAt = {};
      if (filter.dateFrom) where.createdAt.gte = filter.dateFrom;
      if (filter.dateTo) where.createdAt.lte = filter.dateTo;
    }

    return db.application.findMany({
      where,
      include: { job: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async getById(id: string) {
    return db.application.findUnique({
      where: { id },
      include: { job: true },
    });
  }
}
