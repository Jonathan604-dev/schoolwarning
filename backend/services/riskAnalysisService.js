import { callGroq } from "./aiService.js";

/**
 * Risk of a student. With a passMark option, marks below it always give at least Medium:
 * good attendance must not hide a student who is failing.
 */
export const calculateStudentRisk = async (attendance, avgGrade, options = {}) => {
  const result = await analyseRisk(attendance, avgGrade, options);
  const failing = options.passMark && avgGrade !== null && avgGrade !== undefined && avgGrade < options.passMark;
  if (!failing || result.riskLevel !== "Low") return result;
  return {
    ...result,
    riskLevel: "Medium",
    confidenceScore: Math.max(result.confidenceScore, 40),
    analysis: {
      ...result.analysis,
      description: `Average marks ${avgGrade}% are below the ${options.passMark}% limit. Extra support is recommended before the end of the term.`,
      recommendations: ["Plan extra support in the weak subject", "Give practice work and check it weekly", "Discuss the results with the parent"],
    },
  };
};

/**
 * Calculates retention risk level and scoring indicators based on academic records.
 * @param {number|null} attendance - Attendance percentage (0 to 100), null when not recorded yet
 * @param {number|null} avgGrade - Average Grade percentage (0 to 100), null when not recorded yet
 * @param {object} additionalMetrics - Optional engagement factors
 * @returns {Promise<object>} Calculated risk indicators
 */
const analyseRisk = async (attendance, avgGrade, additionalMetrics = {}) => {
  const hasAttendance = attendance !== null && attendance !== undefined;
  const hasGrade = avgGrade !== null && avgGrade !== undefined;
  if (!hasAttendance && !hasGrade) {
    return {
      confidenceScore: 5,
      riskLevel: "Low",
      evaluatedAt: new Date().toISOString(),
      analysis: {
        description: "No attendance or marks have been recorded yet, so risk cannot be assessed.",
        recommendations: ["Record daily attendance", "Enter CAT and examination scores once available"],
        factors: { attendanceRisk: "Not recorded", gradeRisk: "Not recorded" },
      },
    };
  }

  // When only one of the two is recorded it carries the full weight; missing is not zero.
  const attendanceWeight = !hasAttendance ? 0 : hasGrade ? 0.55 : 1;
  const gradeWeight = 1 - attendanceWeight;

  // Normalizing scores
  const normalizedAttendance = Math.min(Math.max(attendance, 0), 100);
  const normalizedGrade = Math.min(Math.max(avgGrade, 0), 100);

  // Compute a custom weighted retention score (0 to 100)
  const retentionScore = (normalizedAttendance * attendanceWeight) + (normalizedGrade * gradeWeight);

  // Calculate raw dropout probability (0 to 100)
  let dropoutProbability = 100 - retentionScore;

  // Apply modifiers for additional factors (discipline and fees paid progress)
  // Not recorded gives NaN, which adds nothing.
  const disciplineScore = parseInt(additionalMetrics.disciplineScore);
  const feesPaidPercent = parseInt(additionalMetrics.feesPaidPercent);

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
  let attendanceRisk = !hasAttendance ? "Not recorded" : normalizedAttendance < 80 ? "Critical factor" : "Normal";
  let gradeRisk = !hasGrade ? "Not recorded" : normalizedGrade < 60 ? "Critical factor" : "Normal";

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
  if (!additionalMetrics.skipAi && groqApiKey && groqApiKey !== "your_groq_api_key_here") {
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
Calculated risk score (use this as confidenceScore): ${finalScore}
Attendance: ${hasAttendance ? `${normalizedAttendance}%` : "not recorded yet, do not treat as low"}
Average Grade: ${hasGrade ? `${normalizedGrade}%` : "not recorded yet, do not treat as low"}
LMS Activity Count: ${additionalMetrics.lmsActivityCount || "N/A"}
Disciplinary Conduct Score: ${Number.isNaN(disciplineScore) ? "not recorded" : `${disciplineScore}/100`}
Tuition Fees Paid: ${Number.isNaN(feesPaidPercent) ? "not recorded" : `${feesPaidPercent}%`}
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
