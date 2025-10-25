
import {
  collection, query, where, getDocs, writeBatch, doc, Timestamp, updateDoc, getDoc, setDoc, type DocumentData
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { scol, sdoc } from "@/lib/schoolPath";

type SeedOptions = {
    schoolId: string;
    tripId?: string;
    routeId?: string | null;
    busId?: string | null;
    direction: "toSchool" | "fromSchool";
    tripDate?: Date; // For absence checking
    mode: 'count' | 'write';
    passengerData?: { id: string; data: any; }[]; // Only for 'write' mode
};

/**
 * Seeds passengers for a trip from students assigned to the same route or bus,
 * or just counts them.
 * In 'count' mode, it returns the passenger data without writing.
 * In 'write' mode, it writes the provided passenger data to the database.
 */
export async function seedPassengersForTrip(opts: SeedOptions) {
  const { schoolId, tripId, routeId, busId, direction, tripDate, mode } = opts;

  // --- Mode: count ---
  if (mode === 'count') {
    const studentsCol = scol(schoolId, "students");
    const candidates = new Map<string, { id: string; data: DocumentData }>();

    // Query by route first
    if (routeId) {
      const qRoute = query(studentsCol, where("assignedRouteId", "==", routeId));
      const sRoute = await getDocs(qRoute);
      sRoute.forEach(d => candidates.set(d.id, { id: d.id, data: d.data() }));
    }
    
    // Then query by bus and merge results (if no route was specified or to add bus-only students)
    if (busId) {
        const qBus = query(studentsCol, where("assignedBusId", "==", busId));
        const sBus = await getDocs(qBus);
        sBus.forEach(d => {
            if (!candidates.has(d.id)) { // Avoid duplicates
                candidates.set(d.id, { id: d.id, data: d.data() });
            }
        });
    }

    // Filter out students with absences for the trip date
    if (tripDate) {
      const absencesCol = scol(schoolId, "absences");
      
      // Create start and end of day timestamps for range query
      const startOfDay = new Date(tripDate.getFullYear(), tripDate.getMonth(), tripDate.getDate());
      const endOfDay = new Date(tripDate.getFullYear(), tripDate.getMonth(), tripDate.getDate() + 1);
      
      const qAbsences = query(
        absencesCol, 
        where("date", ">=", Timestamp.fromDate(startOfDay)),
        where("date", "<", Timestamp.fromDate(endOfDay))
      );
      const absenceSnap = await getDocs(qAbsences);
      
      const absentStudentIds = new Set<string>();
      absenceSnap.forEach(doc => {
        const data = doc.data();
        if (data.studentId) {
          absentStudentIds.add(data.studentId);
        }
      });

      // Remove absent students from candidates
      absentStudentIds.forEach(studentId => {
        candidates.delete(studentId);
      });
    }
    
    return { passengerData: Array.from(candidates.values()) };
  }

  // --- Mode: write ---
  if (mode === 'write') {
    if (!tripId || !opts.passengerData || opts.passengerData.length === 0) {
      return { created: 0, skipped: 0 };
    }

    const passengersCol = collection(sdoc(schoolId, "trips", tripId), "passengers");
    const batch = writeBatch(db);
    let created = 0;

    for (const s of opts.passengerData) {
      const name = s.data.name || s.data.fullName || s.data.displayName ||
                   (s.data.firstName && s.data.lastName ? `${s.data.firstName} ${s.data.lastName}` : "Student");

      // Direction-based seeding rules
      let pickupLocation: { lat: number; lng: number } | null = null;
      let dropLocation: { lat: number; lng: number } | null = null;

      if (direction === "toSchool") {
        // toSchool: pickup = student home, drop = school
        if (s.data.pickupLat && s.data.pickupLng) {
          pickupLocation = { lat: s.data.pickupLat, lng: s.data.pickupLng };
        } else if (s.data.homeLat && s.data.homeLng) {
          pickupLocation = { lat: s.data.homeLat, lng: s.data.homeLng };
        }
        // dropLocation will be set to school coordinates by the trip management system
      } else if (direction === "fromSchool") {
        // fromSchool: pickup = school, drop = student home
        if (s.data.pickupLat && s.data.pickupLng) {
          dropLocation = { lat: s.data.pickupLat, lng: s.data.pickupLng };
        } else if (s.data.homeLat && s.data.homeLng) {
          dropLocation = { lat: s.data.homeLat, lng: s.data.homeLng };
        }
        // pickupLocation will be set to school coordinates by the trip management system
      }

      const passengerRef = doc(passengersCol, s.id);
      batch.set(passengerRef, {
        schoolId,
        studentId: s.id,
        studentName: name,
        status: "pending",
        direction,
        pickupLocation,
        dropLocation,
        boardedAt: null,
        droppedAt: null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      created++;
    }

    if (created > 0) {
      await batch.commit();
    }
    return { created, skipped: 0 };
  }

  // Should not happen
  return { created: 0, skipped: 0, passengerData: [] };
}


export async function boardStudent(schoolId: string, tripId: string, studentId: string) {
  const ref = sdoc(schoolId, `trips/${tripId}/passengers`, studentId);
  return updateDoc(ref, {
    status: "boarded",
    boardedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

export async function dropStudent(schoolId: string, tripId: string, studentId: string) {
  const ref = sdoc(schoolId, `trips/${tripId}/passengers`, studentId);
  return updateDoc(ref, {
    status: "dropped",
    droppedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

export async function markAbsent(schoolId: string, tripId: string, studentId: string, markedBy?: string) {
  const ref = sdoc(schoolId, `trips/${tripId}/passengers`, studentId);
  
  // Update trip passenger status
  await updateDoc(ref, {
    status: "absent",
    updatedAt: Timestamp.now(),
  });

  // Get student and trip information for the absence record
  const [passengerSnap, tripSnap, studentSnap] = await Promise.all([
    getDoc(ref),
    getDoc(sdoc(schoolId, "trips", tripId)),
    getDoc(sdoc(schoolId, "students", studentId))
  ]);

  if (passengerSnap.exists() && tripSnap.exists() && studentSnap.exists()) {
    const passengerData = passengerSnap.data();
    const tripData = tripSnap.data();
    const studentData = studentSnap.data();

    // Create absence record in school absences collection
    const absenceRef = doc(scol(schoolId, "absences"));
    await setDoc(absenceRef, {
      studentId,
      studentName: passengerData.studentName || studentData.name || 'Unknown Student',
      parentId: studentData.parentId,
      parentName: studentData.parentName,
      parentEmail: studentData.parentEmail,
      parentPhone: studentData.parentPhone,
      date: tripData.createdAt || Timestamp.now(),
      reason: 'Marked absent during trip',
      type: 'other',
      status: 'approved', // Driver/supervisor marking is automatically approved
      submittedAt: Timestamp.now(),
      submittedBy: markedBy || 'driver',
      reviewedAt: Timestamp.now(),
      reviewedBy: markedBy || 'driver',
      notes: `Marked absent during ${tripData.direction} trip`,
      schoolId,
      tripId,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  }
}

export async function handleSameDayAbsence(schoolId: string, studentId: string, absenceDate: string) {
  // Find active trips for the date and remove/mark absent the student
  const tripsCol = scol(schoolId, "trips");
  const tripDate = new Date(absenceDate);
  const startOfDay = new Date(tripDate.getFullYear(), tripDate.getMonth(), tripDate.getDate());
  const endOfDay = new Date(tripDate.getFullYear(), tripDate.getMonth(), tripDate.getDate() + 1);

  const qTrips = query(
    tripsCol,
    where("status", "in", ["scheduled", "active"]),
    where("createdAt", ">=", Timestamp.fromDate(startOfDay)),
    where("createdAt", "<", Timestamp.fromDate(endOfDay))
  );

  const tripSnap = await getDocs(qTrips);
  const batch = writeBatch(db);

  for (const tripDoc of tripSnap.docs) {
    const passengerRef = sdoc(schoolId, `trips/${tripDoc.id}/passengers`, studentId);
    
    // Check if passenger exists
    const passengerSnap = await getDoc(passengerRef);
    if (passengerSnap.exists()) {
      // Mark as absent instead of deleting to maintain audit trail
      batch.update(passengerRef, {
        status: "absent",
        updatedAt: Timestamp.now(),
      });
    }
  }

  if (tripSnap.docs.length > 0) {
    await batch.commit();
  }

  return { tripsUpdated: tripSnap.docs.length };
}

// Direction-based status transitions
export async function boardStudentDirectional(
  schoolId: string, 
  tripId: string, 
  studentId: string, 
  direction: "toSchool" | "fromSchool"
) {
  const ref = sdoc(schoolId, `trips/${tripId}/passengers`, studentId);
  
  // Get current passenger data to validate transition
  const passengerSnap = await getDoc(ref);
  if (!passengerSnap.exists()) {
    throw new Error("Passenger not found");
  }
  
  const passengerData = passengerSnap.data();
  
  // Validate status transition based on direction
  if (direction === "toSchool") {
    // toSchool: only allow pending → boarded at home locations
    if (passengerData.status !== "pending") {
      throw new Error(`Cannot board student with status: ${passengerData.status}`);
    }
  } else if (direction === "fromSchool") {
    // fromSchool: only allow pending → boarded at school
    if (passengerData.status !== "pending") {
      throw new Error(`Cannot board student with status: ${passengerData.status}`);
    }
  }

  return updateDoc(ref, {
    status: "boarded",
    boardedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

export async function dropStudentDirectional(
  schoolId: string, 
  tripId: string, 
  studentId: string, 
  direction: "toSchool" | "fromSchool"
) {
  const ref = sdoc(schoolId, `trips/${tripId}/passengers`, studentId);
  
  // Get current passenger data to validate transition
  const passengerSnap = await getDoc(ref);
  if (!passengerSnap.exists()) {
    throw new Error("Passenger not found");
  }
  
  const passengerData = passengerSnap.data();
  
  // Validate status transition based on direction
  if (direction === "toSchool") {
    // toSchool: only allow boarded → dropped at school (mass action)
    if (passengerData.status !== "boarded") {
      throw new Error(`Cannot drop student with status: ${passengerData.status}`);
    }
  } else if (direction === "fromSchool") {
    // fromSchool: only allow boarded → dropped at individual homes
    if (passengerData.status !== "boarded") {
      throw new Error(`Cannot drop student with status: ${passengerData.status}`);
    }
  }

  return updateDoc(ref, {
    status: "dropped",
    droppedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

// Mass drop all boarded students for toSchool trips
export async function massDropAllBoarded(schoolId: string, tripId: string) {
  const passengersCol = scol(schoolId, `trips/${tripId}/passengers`);
  const qBoarded = query(passengersCol, where("status", "==", "boarded"));
  const boardedSnap = await getDocs(qBoarded);
  
  if (boardedSnap.empty) {
    return { droppedCount: 0 };
  }

  const batch = writeBatch(db);
  let droppedCount = 0;

  boardedSnap.forEach(doc => {
    batch.update(doc.ref, {
      status: "dropped",
      droppedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    droppedCount++;
  });

  await batch.commit();
  return { droppedCount };
}
