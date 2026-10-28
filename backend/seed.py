from werkzeug.security import generate_password_hash
from app import app, calculate_match, generate_matches
from models import db, User, StudentProfile, CompanyProfile, Internship, CV, Match

PASSWORD_HASH = generate_password_hash('test123')

COMPANIES = [  # name, city, vetted
    ("Cedar Tech", "Beirut", True),
    ("Byblos Digital", "Mount Lebanon", True),
    ("Levant Analytics", "Beirut", False),
    ("Phoenicia Marketing", "Beirut", True),
    ("Tripoli Soft", "North Lebanon", False),
]

INTERNSHIPS = [  # company index, title, city, months, mode, skills
    (0, "Python Developer Intern", "Beirut", 3, "Hybrid", "Python, SQL, Flask"),
    (0, "Data Analyst Intern", "Beirut", 3, "On-site", "Python, SQL, Excel, Data Analysis"),
    (1, "Backend Intern", "Mount Lebanon", 4, "Remote", "Python, Flask, SQL"),
    (2, "Data Science Intern", "Beirut", 3, "Hybrid", "Python, Machine Learning, Data Analysis"),
    (3, "Marketing Intern", "Beirut", 2, "On-site", "Marketing, Social Media, Communication"),
    (4, "Web Developer Intern", "North Lebanon", 3, "Remote", "HTML, CSS, JavaScript"),
    (1, "Frontend Intern", "Mount Lebanon", 3, "Hybrid", "HTML, CSS, JavaScript, React"),
]

STUDENTS = [  # name, city, major, skills, internships applied to
    ("Rami Khoury", "Beirut", "Computer Science", "Python, SQL, Flask, Excel", [0, 2, 3]),
    ("Lina Haddad", "Beirut", "Data Science", "Python, SQL, Data Analysis, Excel", [0, 1, 3]),
    ("Omar Saab", "Mount Lebanon", "Software Engineering", "Python, Flask, SQL", [0, 2]),
    ("Maya Nasr", "Beirut", "Computer Science", "Python, Machine Learning, Data Analysis", [3, 1]),
    ("Sara Fares", "Beirut", "Marketing", "Marketing, Social Media, Communication", [4]),
    ("Karim Daher", "North Lebanon", "Computer Science", "HTML, CSS, JavaScript, React", [5, 6]),
    ("Nour Aoun", "Mount Lebanon", "Information Technology", "HTML, CSS, JavaScript", [6, 5]),
    ("Hadi Mansour", "Beirut", "Business", "Python, SQL, Excel", [0, 1]),
    ("Tala Rizk", "Mount Lebanon", "Marketing", "Marketing, Communication, Excel", [4]),
    ("Ziad Karam", "Beirut", "Computer Science", "Python, Flask, SQL, Data Analysis", [0, 2, 1]),
]

with app.app_context():
    db.create_all()
    if User.query.filter_by(email='seed.company1@test.com').first():
        print("Seed data already exists. Stop the server, delete instance/internship.db, and run again.")
        raise SystemExit

    company_profiles = []
    for n, (name, city, vetted) in enumerate(COMPANIES, start=1):
        user = User(email=f'seed.company{n}@test.com', password=PASSWORD_HASH, role='company')
        db.session.add(user)
        db.session.flush()
        profile = CompanyProfile(company_id=user.user_id, company_name=name, city=city,
                                 is_vetted=vetted, is_blacklisted=False)
        db.session.add(profile)
        company_profiles.append(profile)

    internships = []
    for company_idx, title, city, months, mode, skills in INTERNSHIPS:
        internship = Internship(company_id=company_profiles[company_idx].company_id, title=title,
                                city=city, duration_months=months, work_mode=mode,
                                required_skills=skills, status='open')
        db.session.add(internship)
        internships.append(internship)
    db.session.flush()

    students = []
    for n, (name, city, major, skills, applied) in enumerate(STUDENTS, start=1):
        user = User(email=f'seed.student{n}@test.com', password=PASSWORD_HASH, role='student')
        db.session.add(user)
        db.session.flush()
        db.session.add(StudentProfile(student_id=user.user_id, fullName=name, city=city, major=major))
        db.session.add(CV(student_id=user.user_id, skills=skills,
                          education_extracted='', experience=''))
        students.append((user.user_id, applied))
    db.session.commit()

    for student_id, applied in students:
        generate_matches(student_id)
        student = StudentProfile.query.get(student_id)
        cv = CV.query.filter_by(student_id=student_id).first()
        for idx in applied:
            internship = internships[idx]
            match = Match.query.filter_by(student_id=student_id,
                                          internship_id=internship.internship_id).first()
            if not match:
                match = Match(student_id=student_id, internship_id=internship.internship_id,
                              match_score=calculate_match(student, cv, internship)[0])
                db.session.add(match)
            match.status = 'applied'
        db.session.commit()

    print("Seed data created. Password for every account: test123")
    print("Company user_ids:", [c.company_id for c in company_profiles])
    print("Student user_ids:", [s[0] for s in students])