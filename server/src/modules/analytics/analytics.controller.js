import * as analyticsService from './analytics.service.js';
import { sendSuccess } from '../../utils/errors.js';

export async function overview(req, res) {
  const data = await analyticsService.getOverviewAnalytics(req.user, req.query);
  return sendSuccess(res, data);
}

export async function report(req, res) {
  const data = await analyticsService.generateOperationalReport(req.user, req.query);

  if (req.query.format === 'csv') {
    const rows = [
      ['Metric', 'Value'],
      ['Period From', data.period.from],
      ['Period To', data.period.to],
      ['Total Vehicles', data.vehicles.total],
      ['Eligible Vehicles', data.vehicles.eligible],
      ['Vehicle Availability (%)', data.vehicles.availabilityRatePct ?? 'N/A'],
      ['Fleet Utilization (%)', data.vehicles.utilizationRatePct ?? 'N/A'],
      ['Vehicle Downtime (hrs)', data.vehicles.downtimeHours],
      ['Active Trips', data.trips.activeTrips],
      ['Completed Trips', data.trips.completedTrips],
      ['Cancelled Trips', data.trips.cancelledTrips],
      ['Delayed Trips', data.trips.delayedTrips],
      ['Trip Completion Rate (%)', data.trips.completionRatePct ?? 'N/A'],
      ['Total Completed Distance (km)', data.trips.totalDistanceKm],
      ['Fuel Expenditure', data.fuel.totalExpenditure],
      ['Fuel Efficiency (km/L)', data.fuel.efficiencyKmPerLitre ?? 'N/A'],
      ['Maintenance Expenditure', data.maintenance.totalExpenditure],
      ['Approved Expenses', data.expenses.APPROVED],
      ['Cost Per Kilometer', data.financials.costPerKilometer ?? 'N/A'],
    ];

    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fleetsphere-operational-report.csv"');
    return res.status(200).send(csv);
  }

  return sendSuccess(res, data);
}
