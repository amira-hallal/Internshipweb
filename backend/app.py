from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from markupsafe import escape
from flask import Flask, jsonify, request, g
from flask_cors import CORS
from functools import wraps
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from sqlalchemy import text, inspect
from models import db, User, StudentProfile, CompanyProfile, Internship, CV, Match, Notification
from dotenv import load_dotenv
from email.mime.text import MIMEText
import os
import re
import uuid
import smtplib
import PyPDF2
import docx

load_dotenv()

app = Flask(__name__)

DATABASE_URL = os.getenv('DATABASE_URL')

if DATABASE_URL and DATABASE_URL.startswith('postgres://'):
    DATABASE_URL = DATABASE_URL.replace(
        'postgres://',
        'postgresql://',
        1
    )

app.config['SQLALCHEMY_DATABASE_URI'] = (
    DATABASE_URL or 'sqlite:///internship.db'
)

db.init_app(app)

CORS(app)

UPLOAD_FOLDER = os.getenv(
    'UPLOAD_FOLDER',
    os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads')
)

os.makedirs(UPLOAD_FOLDER, exist_ok=True)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

DEPT_EMAIL = os.getenv('DEPT_EMAIL')
DEPT_EMAIL_PASSWORD = os.getenv('DEPT_EMAIL_PASSWORD')

SECRET_KEY = os.getenv(
    'SECRET_KEY',
    'change-this-for-local-development'
)

serializer = URLSafeTimedSerializer(SECRET_KEY)


BASE_URL = os.getenv(
    'BACKEND_URL',
    'http://127.0.0.1:5000'
)

FRONTEND_URL = os.getenv(
    'FRONTEND_URL',
    'http://127.0.0.1:5500'
)


TOKEN_MAX_AGE = 60 * 60 * 24 * 7
RESET_TOKEN_MAX_AGE = 60 * 30


COMMON_SKILLS = [
    "Python", "Java", "JavaScript", "SQL", "Excel", "PowerPoint",
    "Marketing", "Public Speaking", "Photoshop", "Social Media",
    "Data Analysis", "Machine Learning", "C++", "HTML", "CSS",
    "Project Management", "Communication", "Leadership", "Research",
    "Accounting", "Finance", "Sales", "Customer Service", "Writing",
    "Graphic Design", "Video Editing", "React", "Flask", "Django",
    "Networking", "Teamwork"
]

def make_token(user):
    return serializer.dumps(
        {'user_id': user.user_id, 'role': user.role},
        salt='login'
    )


def optional_user():
    header = request.headers.get('Authorization', '')

    if not header.startswith('Bearer '):
        return None

    try:
        return serializer.loads(
            header[7:],
            salt='login',
            max_age=TOKEN_MAX_AGE
        )

    except (BadSignature, SignatureExpired):
        return None


def auth_required(role=None):
    def decorator(f):

        @wraps(f)
        def wrapper(*args, **kwargs):

            header = request.headers.get('Authorization', '')

            if not header.startswith('Bearer '):
                return jsonify({
                    'error': 'Please log in'
                }), 401

            try:
                data = serializer.loads(
                    header[7:],
                    salt='login',
                    max_age=TOKEN_MAX_AGE
                )

            except SignatureExpired:
                return jsonify({
                    'error': 'Session expired, please log in again'
                }), 401

            except BadSignature:
                return jsonify({
                    'error': 'Invalid session'
                }), 401

            if role and data['role'] != role:
                return jsonify({
                    'error': 'Not allowed for your account type'
                }), 403

            g.user_id = data['user_id']
            g.user_role = data['role']

            return f(*args, **kwargs)

        return wrapper

    return decorator

def extract_text_from_pdf(filepath):
    extracted_text = ""

    with open(filepath, 'rb') as f:
        reader = PyPDF2.PdfReader(f)

        for page in reader.pages:
            extracted_text += page.extract_text() or ""

    return extracted_text


def extract_text_from_docx(filepath):
    document = docx.Document(filepath)

    return "\n".join([
        para.text for para in document.paragraphs
    ])


def extract_skills(text):
    found_skills = []

    for skill in COMMON_SKILLS:
        pattern = r'(?<!\w)' + re.escape(skill) + r'(?!\w)'

        if re.search(pattern, text, re.IGNORECASE):
            found_skills.append(skill)

    return ", ".join(found_skills)


def looks_like_cv(text):
    text_lower = text.lower()

    if len(text_lower.strip()) < 80:
        return False

    main_section_groups = [
        ["education", "academic background"],
        ["work experience", "professional experience", "employment history", "experience"],
        ["professional summary", "career objective", "objective", "profile"],
        ["curriculum vitae", "resume", "résumé"]
    ]

    other_section_groups = [
        ["skills", "technical skills"],
        ["projects"],
        ["certifications"],
        ["languages"],
        ["internships"],
        ["coursework"]
    ]

    main_section_count = sum(
        any(section in text_lower for section in group)
        for group in main_section_groups
    )

    other_section_count = sum(
        any(section in text_lower for section in group)
        for group in other_section_groups
    )

    return main_section_count >= 2 and other_section_count >= 2


def calculate_match(student, cv, internship):

    required = [
        s.strip().lower()
        for s in (internship.required_skills or '').split(',')
        if s.strip()
    ]

    owned = [
        s.strip().lower()
        for s in (cv.skills or '').split(',')
        if s.strip()
    ]

    matched = [
        s for s in required if s in owned
    ]

    skills_score = (
        len(matched) / len(required) * 100
    ) if required else 0

    location_score = 100 if (
        student.city and student.city == internship.city
    ) else 0

    total = round(
        0.8 * skills_score + 0.2 * location_score,
        2
    )

    return (
        total,
        round(skills_score, 2),
        location_score,
        matched
    )

def skill_set(text):
    return {
        s.strip().lower()
        for s in (text or '').split(',')
        if s.strip()
    }


def internship_summary(i, reason=None):
    return {
        'internship_id': i.internship_id,
        'title': i.title,
        'company_name': i.company.company_name,
        'company_description': i.company.description or '',
        'city': i.city,
        'area': i.area,
        'work_mode': i.work_mode,
        'duration_months': i.duration_months,
        'required_skills': i.required_skills,
        'reason': reason
    }

def send_email(msg):

    if not DEPT_EMAIL or not DEPT_EMAIL_PASSWORD:
        print("Email settings are missing in the .env file.")
        return False

    try:
        with smtplib.SMTP_SSL(
            'smtp.gmail.com',
            465,
            timeout=20
        ) as server:

            server.login(
                DEPT_EMAIL,
                DEPT_EMAIL_PASSWORD
            )

            server.send_message(msg)

        return True

    except Exception as e:
        print(f"Port 465 failed: {e}")

    try:
        with smtplib.SMTP(
            'smtp.gmail.com',
            587,
            timeout=20
        ) as server:

            server.starttls()

            server.login(
                DEPT_EMAIL,
                DEPT_EMAIL_PASSWORD
            )

            server.send_message(msg)

        return True

    except Exception as e:
        print(f"Port 587 failed: {e}")

    return False


def send_password_reset_email(user, reset_link):

    body = (
        f"Hello,\n\n"
        f"We received a request to reset the password for your Internest account.\n\n"
        f"Click the link below to choose a new password:\n"
        f"{reset_link}\n\n"
        f"This link expires in 30 minutes.\n\n"
        f"If you did not request this change, you can ignore this email.\n\n"
        f"Internest Team"
    )

    msg = MIMEText(body)

    msg['Subject'] = 'Reset your Internest password'
    msg['From'] = DEPT_EMAIL
    msg['To'] = user.email

    return send_email(msg)


def notify_department(company, internship, student):

    approve_token = serializer.dumps(
        company.company_id,
        salt='vet-approve'
    )

    reject_token = serializer.dumps(
        company.company_id,
        salt='vet-reject'
    )

    approve_link = f"{BASE_URL}/vet/approve/{approve_token}"
    reject_link = f"{BASE_URL}/vet/reject/{reject_token}"

    body = (
        f"A student has applied to an internship at a company that is not yet vetted by the university.\n\n"
        f"Company: {company.company_name}\n"
        f"Internship: {internship.title}\n"
        f"Student: {student.fullName} ({student.major})\n\n"
        f"APPROVE this company:\n{approve_link}\n\n"
        f"REJECT this company (blacklist):\n{reject_link}\n"
    )

    msg = MIMEText(body)

    msg['Subject'] = f"Vetting Required: {company.company_name}"
    msg['From'] = DEPT_EMAIL
    msg['To'] = DEPT_EMAIL

    if send_email(msg):
        print("Department notified by email.")
    else:
        print("Email failed on both ports.")

def generate_matches(student_id):

    student = StudentProfile.query.get(student_id)

    cv = CV.query.filter_by(
        student_id=student_id
    ).first()

    if not student or not cv:
        return []

    results = []

    for internship in Internship.query.filter_by(
        status='open'
    ).all():

        if internship.company.is_blacklisted:
            continue

        total, skills_score, location_score, matched = calculate_match(
            student,
            cv,
            internship
        )

        if skills_score == 0:
            continue

        match = Match.query.filter_by(
            student_id=student_id,
            internship_id=internship.internship_id
        ).first()

        if match:
            match.match_score = total

        else:
            match = Match(
                student_id=student_id,
                internship_id=internship.internship_id,
                match_score=total,
                status='recommended'
            )

            db.session.add(match)

        results.append({
            'internship_id': internship.internship_id,
            'title': internship.title,
            'match_score': total,
            'matched_skills': matched,
            'status': match.status
        })

    db.session.commit()

    return results


def overall_status(match):

    company = match.internship.company

    if match.status == 'recommended':
        return 'recommended'

    if match.status == 'rejected_by_company':
        return 'rejected_by_company'

    if company.is_blacklisted:
        return 'rejected_by_university'

    if match.status == 'accepted_by_company':

        return (
            'internship_confirmed'
            if company.is_vetted
            else 'accepted_waiting_university'
        )

    return (
        'applied'
        if company.is_vetted
        else 'applied_waiting_university'
    )


def apply_vetting_decision(company_id, approve):

    company = CompanyProfile.query.get(company_id)

    if not company:
        return None, 0

    company.is_vetted = approve
    company.is_blacklisted = not approve

    db.session.commit()

    affected = Match.query.join(Internship).filter(
        Internship.company_id == company_id,
        Match.status.in_([
            'applied',
            'accepted_by_company'
        ])
    ).count()

    return company, affected

@app.route('/')
def home():
    return jsonify({
        'message': 'Backend is running'
    })

@app.route('/register', methods=['POST'])
def register():

    data = request.get_json()

    email = data.get('email')
    password = data.get('password')
    role = data.get('role')

    if not email or not password or not role:
        return jsonify({
            'error': 'Missing email, password, or role'
        }), 400

    if role not in ('student', 'company'):
        return jsonify({
            'error': 'Role must be student or company'
        }), 400

    existing_user = User.query.filter_by(
        email=email
    ).first()

    if existing_user:
        return jsonify({
            'error': 'Email already registered'
        }), 400

    new_user = User(
        email=email,
        password=generate_password_hash(password),
        role=role
    )

    db.session.add(new_user)
    db.session.commit()

    return jsonify({
        'message': 'User registered successfully'
    }), 201


@app.route('/login', methods=['POST'])
def login():

    data = request.get_json()

    email = data.get('email')
    password = data.get('password')

    user = User.query.filter_by(
        email=email
    ).first()

    if not user or not check_password_hash(
        user.password,
        password
    ):
        return jsonify({
            'error': 'Invalid email or password'
        }), 401

    return jsonify({
        'message': 'Login successful',
        'role': user.role,
        'user_id': user.user_id,
        'token': make_token(user)
    }), 200

@app.route('/change-password', methods=['POST'])
@auth_required()
def change_password():

    data = request.get_json(silent=True) or {}

    current_password = data.get('current_password', '')
    new_password = data.get('new_password', '')

    if not current_password or not new_password:
        return jsonify({
            'error': 'Please enter your current and new passwords.'
        }), 400

    if len(new_password) < 8:
        return jsonify({
            'error': 'Your new password must contain at least 8 characters.'
        }), 400

    user = User.query.get(g.user_id)

    if not user:
        return jsonify({
            'error': 'User not found.'
        }), 404

    if not check_password_hash(
        user.password,
        current_password
    ):
        return jsonify({
            'error': 'Your current password is incorrect.'
        }), 400

    if check_password_hash(
        user.password,
        new_password
    ):
        return jsonify({
            'error': 'Your new password must be different from your current password.'
        }), 400

    user.password = generate_password_hash(new_password)

    db.session.commit()

    return jsonify({
        'message': 'Password changed successfully.'
    }), 200

@app.route('/forgot-password', methods=['POST'])
def forgot_password():

    data = request.get_json(silent=True) or {}

    email = (data.get('email') or '').strip().lower()

    if not email:
        return jsonify({
            'error': 'Please enter your email address.'
        }), 400

    generic_response = {
        'message': 'If an account exists with this email, a password reset link will be sent.'
    }

    user = User.query.filter(
        db.func.lower(User.email) == email
    ).first()

    if not user:
        return jsonify(generic_response), 200

    reset_token = serializer.dumps(
        {
            'user_id': user.user_id,
            'password': user.password
        },
        salt='password-reset'
    )

    reset_link = (
        f"{FRONTEND_URL.rstrip('/')}/reset-password.html"
        f"?token={reset_token}"
    )

    if not send_password_reset_email(user, reset_link):
        print("Password reset email could not be sent.")

    return jsonify(generic_response), 200

@app.route('/reset-password', methods=['POST'])
def reset_password():

    data = request.get_json(silent=True) or {}

    token = data.get('token', '')
    new_password = data.get('new_password', '')

    if not token or not new_password:
        return jsonify({
            'error': 'Missing reset token or new password.'
        }), 400

    if len(new_password) < 8:
        return jsonify({
            'error': 'Your new password must contain at least 8 characters.'
        }), 400

    try:
        token_data = serializer.loads(
            token,
            salt='password-reset',
            max_age=RESET_TOKEN_MAX_AGE
        )

    except SignatureExpired:
        return jsonify({
            'error': 'This reset link has expired. Please request a new one.'
        }), 400

    except BadSignature:
        return jsonify({
            'error': 'This reset link is invalid. Please request a new one.'
        }), 400

    user = User.query.get(
        token_data.get('user_id')
    )

    if not user:
        return jsonify({
            'error': 'Account not found.'
        }), 404

    if user.password != token_data.get('password'):
        return jsonify({
            'error': 'This reset link has already been used or is no longer valid.'
        }), 400

    if check_password_hash(
        user.password,
        new_password
    ):
        return jsonify({
            'error': 'Please choose a password different from your old password.'
        }), 400

    user.password = generate_password_hash(new_password)

    db.session.commit()

    return jsonify({
        'message': 'Your password has been reset successfully. You can now log in.'
    }), 200

@app.route('/me', methods=['GET'])
@auth_required()
def me():

    user = User.query.get(g.user_id)

    if not user:
        return jsonify({
            'error': 'User not found'
        }), 404

    info = {
        'user_id': user.user_id,
        'email': user.email,
        'role': user.role,
        'profile': None
    }

    if user.role == 'student':

        p = StudentProfile.query.get(user.user_id)

        if p:
            info['profile'] = {
                'fullName': p.fullName,
                'city': p.city,
                'area': p.area,
                'major': p.major,
                'skills': p.cv.skills if p.cv else '',
                'has_cv': p.cv is not None
            }

    else:

        p = CompanyProfile.query.get(user.user_id)

        if p:
            info['profile'] = {
                'company_name': p.company_name,
                'description': p.description or '',
                'city': p.city,
                'area': p.area,
                'is_vetted': p.is_vetted,
                'is_blacklisted': p.is_blacklisted
            }

    return jsonify(info), 200

@app.route('/notifications', methods=['GET'])
@auth_required()
def get_notifications():

    notifications = Notification.query.filter_by(
        user_id=g.user_id
    ).order_by(
        Notification.created_at.desc(),
        Notification.notification_id.desc()
    ).all()

    unread_count = Notification.query.filter_by(
        user_id=g.user_id,
        is_read=False
    ).count()

    return jsonify({
        'notifications': [{
            'notification_id': n.notification_id,
            'title': n.title,
            'message': n.message,
            'notification_type': n.notification_type,
            'match_id': n.match_id,
            'is_read': n.is_read,
            'created_at': n.created_at.isoformat()
        } for n in notifications],
        'unread_count': unread_count
    }), 200


@app.route('/notifications/<int:notification_id>/read', methods=['PUT'])
@auth_required()
def mark_notification_read(notification_id):

    notification = Notification.query.filter_by(
        notification_id=notification_id,
        user_id=g.user_id
    ).first()

    if not notification:
        return jsonify({
            'error': 'Notification not found'
        }), 404

    notification.is_read = True

    db.session.commit()

    return jsonify({
        'message': 'Notification marked as read'
    }), 200


@app.route('/notifications/read-all', methods=['PUT'])
@auth_required()
def mark_all_notifications_read():

    Notification.query.filter_by(
        user_id=g.user_id,
        is_read=False
    ).update({
        'is_read': True
    })

    db.session.commit()

    return jsonify({
        'message': 'All notifications marked as read'
    }), 200

@app.route('/student-profile', methods=['POST'])
@auth_required('student')
def create_student_profile():

    data = request.get_json()

    student_id = g.user_id

    if StudentProfile.query.get(student_id):
        return jsonify({
            'error': 'Profile already exists'
        }), 400

    new_profile = StudentProfile(
        student_id=student_id,
        fullName=data.get('fullName'),
        city=data.get('city'),
        area=data.get('area'),
        major=data.get('major')
    )

    db.session.add(new_profile)
    db.session.commit()

    return jsonify({
        'message': 'Student profile created successfully'
    }), 201


@app.route('/edit-profile', methods=['PUT'])
@auth_required('student')
def edit_student_profile():

    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return jsonify({
            'error': 'Provide at least one profile field to update'
        }), 400

    profile = StudentProfile.query.get(g.user_id)

    if not profile:
        return jsonify({
            'error': 'Create your profile first'
        }), 404

    fields = (
        'fullName',
        'city',
        'area',
        'major'
    )

    for field in fields:
        if field in data:
            setattr(profile, field, data[field])

    if not any(field in data for field in fields):
        return jsonify({
            'error': 'No editable profile fields provided'
        }), 400

    db.session.commit()

    if profile.cv:
        generate_matches(g.user_id)

    return jsonify({
        'message': 'Student profile updated successfully'
    }), 200

@app.route('/company-profile', methods=['POST'])
@auth_required('company')
def create_company_profile():

    data = request.get_json(silent=True) or {}

    company_id = g.user_id

    if CompanyProfile.query.get(company_id):
        return jsonify({
            'error': 'Profile already exists'
        }), 400

    new_profile = CompanyProfile(
        company_id=company_id,
        company_name=data.get('company_name'),
        description=data.get('description', ''),
        city=data.get('city'),
        area=data.get('area')
    )

    db.session.add(new_profile)
    db.session.commit()

    return jsonify({
        'message': 'Company profile created successfully'
    }), 201


@app.route('/company-profile', methods=['PUT'])
@auth_required('company')
def edit_company_profile():

    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return jsonify({
            'error': 'Provide at least one company field to update'
        }), 400

    profile = CompanyProfile.query.get(g.user_id)

    if not profile:
        return jsonify({
            'error': 'Create your company profile first'
        }), 404

    fields = (
        'company_name',
        'description',
        'city',
        'area'
    )

    for field in fields:
        if field in data:
            setattr(profile, field, data[field])

    if not any(field in data for field in fields):
        return jsonify({
            'error': 'No editable company fields provided'
        }), 400

    db.session.commit()

    return jsonify({
        'message': 'Company profile updated successfully'
    }), 200

@app.route('/my-internships', methods=['GET'])
@auth_required('company')
def my_internships():

    internships = Internship.query.filter_by(
        company_id=g.user_id
    ).order_by(
        Internship.internship_id.desc()
    ).all()

    return jsonify([{
        'internship_id': internship.internship_id,
        'title': internship.title,
        'city': internship.city,
        'area': internship.area,
        'duration_months': internship.duration_months,
        'work_mode': internship.work_mode,
        'required_skills': internship.required_skills,
        'status': internship.status
    } for internship in internships]), 200


@app.route('/internship', methods=['POST'])
@auth_required('company')
def create_internship():

    data = request.get_json()

    company = CompanyProfile.query.get(g.user_id)

    if not company:
        return jsonify({
            'error': 'Create your company profile first'
        }), 400

    if company.is_blacklisted:
        return jsonify({
            'error': 'Your company is not approved by the university'
        }), 403

    new_internship = Internship(
        company_id=g.user_id,
        title=data.get('title'),
        city=data.get('city'),
        area=data.get('area'),
        duration_months=int(data.get('duration_months')),
        work_mode=data.get('work_mode'),
        required_skills=data.get('required_skills'),
        status='open'
    )

    db.session.add(new_internship)
    db.session.commit()

    return jsonify({
        'message': 'Internship posted successfully',
        'internship_id': new_internship.internship_id
    }), 201


@app.route('/internship/<int:internship_id>', methods=['PUT'])
@auth_required('company')
def edit_internship(internship_id):

    data = request.get_json()

    internship = Internship.query.get(internship_id)

    if not internship:
        return jsonify({
            'error': 'Internship not found'
        }), 404

    if internship.company_id != g.user_id:
        return jsonify({
            'error': 'This is not your internship'
        }), 403

    internship.title = data.get(
        'title',
        internship.title
    )

    internship.city = data.get(
        'city',
        internship.city
    )

    internship.area = data.get(
        'area',
        internship.area
    )

    internship.duration_months = data.get(
        'duration_months',
        internship.duration_months
    )

    internship.work_mode = data.get(
        'work_mode',
        internship.work_mode
    )

    internship.required_skills = data.get(
        'required_skills',
        internship.required_skills
    )

    db.session.commit()

    return jsonify({
        'message': 'Internship updated successfully'
    }), 200


@app.route('/internship/<int:internship_id>/close', methods=['PUT'])
@auth_required('company')
def close_internship(internship_id):

    internship = Internship.query.get(internship_id)

    if not internship:
        return jsonify({
            'error': 'Internship not found'
        }), 404

    if internship.company_id != g.user_id:
        return jsonify({
            'error': 'This is not your internship'
        }), 403

    internship.status = 'closed'

    db.session.commit()

    return jsonify({
        'message': 'Internship closed successfully'
    }), 200

@app.route('/upload-cv', methods=['POST'])
@auth_required('student')
def upload_cv():

    student_id = g.user_id

    file = request.files.get('cv_file')

    if not file:
        return jsonify({
            'error': 'Missing file'
        }), 400

    student = StudentProfile.query.get(student_id)

    if not student:
        return jsonify({
            'error': 'Create your profile first'
        }), 400

    filename = (
        f"{student_id}_{uuid.uuid4().hex}_"
        f"{secure_filename(file.filename)}"
    )

    if not filename.lower().endswith(('.pdf', '.docx')):
        return jsonify({
            'error': 'Unsupported file type. Please upload PDF or DOCX.'
        }), 400

    filepath = os.path.join(
        app.config['UPLOAD_FOLDER'],
        filename
    )

    file.save(filepath)

    if filename.lower().endswith('.pdf'):
        extracted_text = extract_text_from_pdf(filepath)

    else:
        extracted_text = extract_text_from_docx(filepath)

    if not looks_like_cv(extracted_text):

        os.remove(filepath)

        existing_cv = CV.query.filter_by(
            student_id=student_id
        ).first()

        if existing_cv:

            db.session.delete(existing_cv)

            Match.query.filter_by(
                student_id=student_id,
                status='recommended'
            ).delete()

            db.session.commit()

        return jsonify({
            'error': 'This document does not look like a CV. Please upload a valid CV.'
        }), 400

    skills = extract_skills(extracted_text)

    existing_cv = CV.query.filter_by(
        student_id=student_id
    ).first()

    if existing_cv:

        existing_cv.skills = skills
        existing_cv.experience = extracted_text[:2000]

    else:

        db.session.add(
            CV(
                student_id=student_id,
                skills=skills,
                experience=extracted_text[:2000]
            )
        )

    db.session.commit()

    matches = generate_matches(student_id)

    return jsonify({
        'message': 'CV uploaded and processed successfully',
        'extracted_skills': skills,
        'matches_found': len(matches)
    }), 201

@app.route('/internships', methods=['GET'])
def browse_internships():

    city = request.args.get('city')
    area = request.args.get('area')
    work_mode = request.args.get('work_mode')
    duration_months = request.args.get('duration_months')
    skills = request.args.get('skills')
    company_name = request.args.get('company')

    query = Internship.query.join(
        CompanyProfile
    ).filter(
        Internship.status == 'open',
        CompanyProfile.is_blacklisted.is_(False)
    )

    if city:
        query = query.filter(
            Internship.city.ilike(city.strip())
        )

    if work_mode:
        query = query.filter(
            Internship.work_mode == work_mode
        )

    if duration_months:
        query = query.filter(
            Internship.duration_months == int(duration_months)
        )

    if skills:
        query = query.filter(
            Internship.required_skills.ilike(f'%{skills}%')
        )

    if company_name:
        query = query.filter(
            CompanyProfile.company_name.ilike(f'%{company_name}%')
        )

    user = optional_user()

    student = None
    cv = None

    if user and user['role'] == 'student':

        student = StudentProfile.query.get(
            user['user_id']
        )

        cv = CV.query.filter_by(
            student_id=user['user_id']
        ).first()

    applied_ids = set()

    if student:

        applied_ids = {
            match.internship_id
            for match in Match.query.filter(
                Match.student_id == user['user_id'],
                Match.status != 'recommended'
            ).all()
        }

    results = []

    selected_area = (area or '').strip().lower()

    for internship in query.all():

        item = internship_summary(internship)

        item['company_id'] = internship.company_id

        matched_skills = []
        score = None

        if student and cv:

            score, skills_score, location_score, matched_skills = (
                calculate_match(
                    student,
                    cv,
                    internship
                )
            )

        internship_area = (
            internship.area or ''
        ).strip().lower()

        if selected_area and student and cv:

            if internship_area == selected_area:

                if not matched_skills:
                    continue

                item['matches_cv'] = True

            else:
                item['matches_cv'] = False

        elif selected_area:

            item['matches_cv'] = False

        else:

            item['matches_cv'] = bool(matched_skills)

        item['match_score'] = score
        item['matched_skills'] = matched_skills

        item['has_applied'] = (
            internship.internship_id in applied_ids
        )

        results.append(item)

    if student and cv:

        results.sort(
            key=lambda item: item['match_score'] or 0,
            reverse=True
        )

    return jsonify(results), 200

@app.route('/internships/<int:internship_id>/also-applied', methods=['GET'])
def also_applied(internship_id):

    internship = Internship.query.get(internship_id)

    if not internship:
        return jsonify({
            'error': 'Internship not found'
        }), 404

    company_id = internship.company_id

    already = set()

    user = optional_user()

    if user and user['role'] == 'student':

        already = {
            m.internship_id
            for m in Match.query.filter(
                Match.student_id == user['user_id'],
                Match.status != 'recommended'
            ).all()
        }

    applicant_ids = [
        m.student_id
        for m in Match.query.filter(
            Match.internship_id == internship_id,
            Match.status != 'recommended'
        ).all()
    ]

    counts = {}

    if applicant_ids:

        others = Match.query.join(
            Internship
        ).filter(
            Match.student_id.in_(applicant_ids),
            Match.status != 'recommended',
            Match.internship_id != internship_id,
            Internship.company_id != company_id,
            Internship.status == 'open'
        ).all()

        for m in others:

            if (
                m.internship.company.is_blacklisted
                or m.internship_id in already
            ):
                continue

            counts[m.internship_id] = (
                counts.get(m.internship_id, 0) + 1
            )

    results = []

    if counts:

        basis = 'also_applied'

        for iid, count in sorted(
            counts.items(),
            key=lambda x: x[1],
            reverse=True
        )[:5]:

            results.append(
                internship_summary(
                    Internship.query.get(iid),
                    f'{count} student(s) who applied here also applied'
                )
            )

    else:

        basis = 'similar_skills'

        base = skill_set(
            internship.required_skills
        )

        scored = []

        for i in Internship.query.filter(
            Internship.status == 'open',
            Internship.company_id != company_id
        ).all():

            if (
                i.company.is_blacklisted
                or i.internship_id in already
            ):
                continue

            other = skill_set(
                i.required_skills
            )

            union = base | other

            if union and base & other:

                scored.append((
                    len(base & other) / len(union),
                    i
                ))

        scored.sort(
            key=lambda x: x[0],
            reverse=True
        )

        for sim, i in scored[:5]:

            results.append(
                internship_summary(
                    i,
                    f'{round(sim * 100)}% of the required skills in common'
                )
            )

    return jsonify({
        'basis': basis,
        'results': results
    }), 200

@app.route('/generate-matches', methods=['POST'])
@auth_required('student')
def generate_matches_route():

    results = generate_matches(g.user_id)

    return jsonify(results), 200


@app.route('/my-matches', methods=['GET'])
@auth_required('student')
def my_matches():

    matches = Match.query.filter_by(
        student_id=g.user_id
    ).order_by(
        Match.match_score.desc()
    ).all()

    return jsonify([{
        'internship_id': m.internship_id,
        'title': m.internship.title,
        'company_name': m.internship.company.company_name,
        'company_description': m.internship.company.description or '',
        'match_score': float(m.match_score),
        'status': overall_status(m)
    } for m in matches]), 200


@app.route('/my-applications', methods=['GET'])
@auth_required('student')
def my_applications():

    applications = Match.query.filter(
        Match.student_id == g.user_id,
        Match.status != 'recommended'
    ).order_by(
        Match.match_score.desc()
    ).all()

    return jsonify([{
        'internship_id': m.internship_id,
        'title': m.internship.title,
        'company_name': m.internship.company.company_name,
        'company_description': m.internship.company.description or '',
        'match_score': float(m.match_score),
        'status': overall_status(m)
    } for m in applications]), 200


@app.route('/apply', methods=['POST'])
@auth_required('student')
def apply_to_internship():

    data = request.get_json()

    student_id = g.user_id
    internship_id = int(data.get('internship_id'))

    match = Match.query.filter_by(
        student_id=student_id,
        internship_id=internship_id
    ).first()

    internship = Internship.query.get(internship_id)

    if not internship:
        return jsonify({
            'error': 'Internship not found'
        }), 404

    company = internship.company

    if company.is_blacklisted:
        return jsonify({
            'error': 'This company is not approved by the university'
        }), 400

    if match and match.status != 'recommended':
        return jsonify({
            'error': f'Cannot apply. Current status: {match.status}'
        }), 400

    if not match:

        match = Match(
            student_id=student_id,
            internship_id=internship_id,
            match_score=0,
            status='applied'
        )

        db.session.add(match)

    else:
        match.status = 'applied'

    db.session.flush()

    student = StudentProfile.query.get(student_id)

    notification = Notification(
        user_id=company.company_id,
        recipient_id=company.company_id,
        title="New Internship Application",
        message=(
            f"{student.fullName or 'A student'} applied for "
            f"{internship.title}."
        ),
        notification_type='new_application',
        match_id=match.match_id
    )

    db.session.add(notification)

    db.session.commit()

    if not company.is_vetted:

        already_requested = Match.query.join(
            Internship
        ).filter(
            Internship.company_id == company.company_id,
            Match.status != 'recommended',
            Match.match_id != match.match_id
        ).first()

        if not already_requested:

            notify_department(
                company,
                internship,
                student
            )

    return jsonify({
        'message': 'Application sent to the company'
    }), 200


@app.route('/my-applicants', methods=['GET'])
@auth_required('company')
def my_applicants():

    matches = Match.query.join(
        Internship
    ).filter(
        Internship.company_id == g.user_id,
        Match.status != 'recommended'
    ).order_by(
        Match.match_score.desc()
    ).all()

    result = []

    for m in matches:

        student = m.student
        cv = student.cv

        result.append({
            'match_id': m.match_id,
            'student_name': student.fullName,
            'major': student.major,
            'city': student.city,
            'area': student.area,
            'skills': cv.skills if cv else '',
            'internship_title': m.internship.title,
            'match_score': float(m.match_score),
            'status': overall_status(m),
            'decision_pending': m.status == 'applied'
        })

    return jsonify(result), 200


@app.route('/company-decision', methods=['POST'])
@auth_required('company')
def company_decision():

    data = request.get_json()

    match_id = int(data.get('match_id'))
    decision = data.get('decision')

    match = Match.query.get(match_id)

    if not match:
        return jsonify({
            'error': 'Application not found'
        }), 404

    if match.internship.company_id != g.user_id:
        return jsonify({
            'error': 'This is not your applicant'
        }), 403

    if match.status != 'applied':
        return jsonify({
            'error': f'Already decided. Current status: {match.status}'
        }), 400

    if decision not in ('accept', 'reject'):
        return jsonify({
            'error': 'Decision must be accept or reject'
        }), 400

    match.status = (
        'accepted_by_company'
        if decision == 'accept'
        else 'rejected_by_company'
    )

    company_name = match.internship.company.company_name
    internship_title = match.internship.title

    if decision == 'accept':

        message = (
            f"Your application for {internship_title} at "
            f"{company_name} was accepted."
        )

        notification_type = 'application_accepted'

    else:

        message = (
            f"Your application for {internship_title} at "
            f"{company_name} was rejected."
        )

        notification_type = 'application_rejected'

    notification = Notification(
        user_id=match.student_id,
        recipient_id=match.student_id,
        title="Application Status Update",
        message=message,
        notification_type=notification_type,
        match_id=match.match_id
    )

    db.session.add(notification)
    db.session.commit()

    return jsonify({
        'message': f'Application {decision}ed',
        'status': overall_status(match)
    }), 200

@app.route('/vet/<action>/<token>', methods=['GET'])
def vet_from_email(action, token):

    if action not in ('approve', 'reject'):
        return '<h3>Invalid link.</h3>', 400

    try:

        company_id = serializer.loads(
            token,
            salt=f'vet-{action}',
            max_age=60 * 60 * 24 * 7
        )

    except SignatureExpired:
        return '<h3>This link has expired.</h3>', 400

    except BadSignature:
        return '<h3>Invalid link.</h3>', 400

    company, count = apply_vetting_decision(
        company_id,
        approve=(action == 'approve')
    )

    if not company:
        return '<h3>Company not found.</h3>', 404

    verb = (
        'approved'
        if action == 'approve'
        else 'rejected'
    )

    return (
        f'<h2>Company "{escape(company.company_name)}" {verb}.</h2>'
        f'<p>{count} application(s) affected.</p>'
    )

def initialize_database():

    with app.app_context():

        db.create_all()
        inspector = inspect(db.engine)

        if inspector.has_table('company_profile'):

            columns = [
                column['name']
                for column in inspector.get_columns('company_profile')
            ]

            if 'description' not in columns:

                with db.engine.begin() as connection:

                    connection.execute(
                        text(
                            "ALTER TABLE company_profile "
                            "ADD COLUMN description TEXT"
                        )
                    )

                print("Added description column to company_profile.")


initialize_database()
if __name__ == '__main__':

    app.run(
        host='0.0.0.0',
        port=int(os.getenv('PORT', 5000)),
        debug=os.getenv('FLASK_DEBUG') == '1'
    )
