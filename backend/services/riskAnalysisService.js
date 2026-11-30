import { callGroq } from "./aiService.js";

/**
 * Calculates retention risk level and scoring indicators based on academic records.
 * @param {number} attendance - Attendance percentage (0 to 100)
 * @param {number} avgGrade - Average Grade percentage (0 to 100)
 * @param {object} additionalMetrics - Optional engagement factors
 * @returns {Promise<object>} Calculated risk indicators
 */
export const calculateStudentRisk = async (attendance, avgGrade, additionalMetrics = {}) => {
  const attendanceWeight = 0.55;
  const gradeWeight = 0.45;

  // Normalizing scores
  const normalizedAttendance = Math.min(Math.max(attendance, 0), 100);
  const normalizedGrade = Math.min(Math.max(avgGrade, 0), 100);

  // Compute a custom weighted retention score (0 to 100)
  const retentionScore = (normalizedAttendance * attendanceWeight) + (normalizedGrade * gradeWeight);

  // Calculate raw dropout probability (0 to 100)
  let dropoutProbability = 100 - retentionScore;

  // Apply modifiers for additional factors (discipline and fees paid progress)
  const disciplineScore = additionalMetrics.disciplineScore !== undefined ? parseInt(additionalMetrics.disciplineScore) : 82;
  const feesPaidPercent = additionalMetrics.feesPaidPercent !== undefined ? parseInt(additionalMetrics.feesPaidPercent) : 60;

  if (disciplineScore < 70) dropoutProbability += 20;
  else if (disciplineScore < 85) dropoutProbability += 10;

  if (feesPaidPercent < 50) dropoutProbability += 25;
  else if (feesPaidPercent < 75) dropoutProbability += 12;

  // Clamp dropout probability to realistic bounds (5% to 98%)
  dropoutProbability = Math.min(Math.max(dropoutProbability, 5), 98);
  const finalScore = Math.round(dropoutProbability);

  // Default deterministic fallback values
  let riskLevel = "Low";
  let description = "Student is showing stable academic progression and strong campus attendance.";
  let recommendations = ["Maintain current study habits", "Continue attending regular lectures"];
  let attendanceRisk = normalizedAttendance < 80 ? "Critical factor" : "Normal";
  let gradeRisk = normalizedGrade < 60 ? "Critical factor" : "Normal";

  if (finalScore >= 70) {
    riskLevel = "High";
    description = "Critical alert! Highly compromised attendance or failing grades detected.";
    recommendations = [
      "Schedule urgent academic advisory meeting",
      "Assign peer mentorship and tutoring",
      "Deploy localized counseling and wellness contact",
    ];
  } else if (finalScore >= 40) {
    riskLevel = "Medium";
    description = "Pre-emptive caution flag. Subtle drops in class presence or academic averages.";
    recommendations = [
      "Conduct soft welfare check-in",
      "Recommend targeted lecture review sessions",
      "Provide resources for active study planning",
    ];
  }

  // Try calling Groq AI service for a live, professional analysis
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey && groqApiKey !== "your_groq_api_key_here") {
    const messages = [
      {
        role: "system",
        content: `You are an advanced AI Student Retention specialist at the G.S NYAGATARE — Early Warning System.
Analyze the student's metrics and output a JSON object containing:
- riskLevel: "High" (if confidenceScore >= 70), "Medium" (if confidenceScore is between 40 and 69), or "Low" (if confidenceScore < 40)
- confidenceScore: a number (0-100) representing dropout threat probability (higher means higher risk of dropping out)
- description: a concise clinical description explaining the risk threat based on attendance, grades, disciplinary conduct, and tuition fees payment status
- recommendations: an array of 3-4 highly personalized academic and welfare intervention steps
- factors: an object with attendanceRisk ("Critical factor" or "Normal") and gradeRisk ("Critical factor" or "Normal")

Return ONLY a valid JSON block, no markdown formatting (like \`\`\`json), no conversational text, matching the format:
{
  "riskLevel": "High",
  "confidenceScore": 75,
  "description": "...",
  "recommendations": ["...", "..."],
  "factors": { "attendanceRisk": "...", "gradeRisk": "..." }
}`
      },
      {
        role: "user",
        content: `Student Profile:
Attendance: ${normalizedAttendance}%
Average Grade: ${normalizedGrade}%
LMS Activity Count: ${additionalMetrics.lmsActivityCount || "N/A"}
Disciplinary Conduct Score: ${disciplineScore}/100
Tuition Fees Paid: ${feesPaidPercent}%
Level/Year: ${additionalMetrics.level || "Year 1"}`
      }
    ];

    try {
      const aiResponse = await callGroq(messages, { temperature: 0.3 });
      if (aiResponse) {
        // Strip markdown backticks if any
        let cleanJson = aiResponse.trim();
        if (cleanJson.startsWith("```")) {
          cleanJson = cleanJson.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
        }

        const parsed = JSON.parse(cleanJson);
        if (parsed.riskLevel && parsed.recommendations) {
          return {
            confidenceScore: parsed.confidenceScore || finalScore,
            riskLevel: parsed.riskLevel,
            evaluatedAt: new Date().toISOString(),
            analysis: {
              description: parsed.description,
              recommendations: parsed.recommendations,
              factors: parsed.factors || { attendanceRisk, gradeRisk }
            }
          };
        }
      }
    } catch (err) {
      console.warn("[GROQ AI ASSISTANCE] Error parsing AI response. Falling back to local model:", err.message);
    }
  }

  return {
    confidenceScore: finalScore,
    riskLevel,
    evaluatedAt: new Date().toISOString(),
    analysis: {
      description,
      recommendations,
      factors: {
        attendanceRisk,
        gradeRisk,
      }
    }
  };
};
